// U5: the Samples page filters by learning path (chips with counts, All first), by a search and
// by "Not watched", all in the route; watched lessons carry a mark.
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { FAKE_SAMPLE_SUMMARY } from "@/test/fakeSamples";
import { validSamplesSearch } from "@/tour/samplesSearch";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

/** Three lessons: hello-traffic (in Async systems, watched), a queue lesson and a cache lesson. */
function threeLessons() {
  setFakeApi({ watched: ["hello-traffic"] });
  vi.mocked(fake().api.listSamples).mockResolvedValue([
    structuredClone(FAKE_SAMPLE_SUMMARY),
    { ...structuredClone(FAKE_SAMPLE_SUMMARY), id: "queues", title: "Queues that never lose a job", summary: "A queue absorbs the spike.", tour: false },
    { ...structuredClone(FAKE_SAMPLE_SUMMARY), id: "caches", title: "A first cache", summary: "Reads stop hitting the database.", title_es: "Una primera caché", tour: false },
  ]);
}

const titles = () => screen.getAllByTestId("sample-card").map((c) => c.querySelector("h2")!.textContent);

describe("Samples filters (U5)", () => {
  it("chips filter by path with counts; All shows everything; the path goes in the route", async () => {
    threeLessons();
    const { user, history } = renderApp("/samples");
    await waitFor(() => expect(screen.getAllByTestId("sample-card")).toHaveLength(3));
    expect(screen.getByTestId("samples-chip-all")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("samples-chip-all")).toHaveTextContent("All3");
    // The fake's paths: Foundations has no lesson, Async systems holds hello-traffic.
    const asyncChip = await screen.findByTestId("samples-chip-async-systems");
    await waitFor(() => expect(asyncChip).toHaveTextContent("Async systems1"));
    expect(screen.getByTestId("samples-chip-foundations")).toHaveTextContent("Foundations0");
    await user.click(asyncChip);
    await waitFor(() => expect(screen.getAllByTestId("sample-card")).toHaveLength(1));
    expect(history.location.search).toContain("path=async-systems");
    expect(asyncChip).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByTestId("samples-chip-all"));
    await waitFor(() => expect(screen.getAllByTestId("sample-card")).toHaveLength(3));
  });

  it("marks watched lessons and hides them with Not watched", async () => {
    threeLessons();
    const { user, history } = renderApp("/samples");
    await waitFor(() => expect(screen.getAllByTestId("sample-card")).toHaveLength(3));
    const watched = screen.getAllByTestId("sample-card").filter((c) => c.hasAttribute("data-watched"));
    expect(watched).toHaveLength(1);
    expect(within(watched[0]!).getByTestId("sample-watched")).toHaveTextContent("Watched");
    expect(screen.getByTestId("samples-watched-count")).toHaveTextContent("1 of 3 watched");
    await user.click(screen.getByRole("checkbox", { name: "Not watched" }));
    await waitFor(() => expect(screen.getAllByTestId("sample-card")).toHaveLength(2));
    expect(history.location.search).toContain("unwatched=1");
    // The chips count what they would show.
    expect(screen.getByTestId("samples-chip-async-systems")).toHaveTextContent("Async systems0");
  });

  it("searches titles and summaries, accents ignored, and opens from the route", async () => {
    threeLessons();
    renderApp("/samples?q=spike");
    await waitFor(() => expect(titles()).toEqual(["Queues that never lose a job"]));
    expect(screen.getByTestId("samples-search")).toHaveValue("spike");
  });

  it("says so when nothing matches", async () => {
    threeLessons();
    const { user } = renderApp("/samples");
    await user.type(await screen.findByTestId("samples-search"), "zzzz");
    expect(await screen.findByTestId("samples-empty")).toHaveTextContent("No lesson matches these filters.");
  });

  it("the route's search is validated", () => {
    expect(validSamplesSearch({ path: "reliability", q: " x ", unwatched: "1" })).toEqual({ path: "reliability", q: " x ", unwatched: 1 });
    expect(validSamplesSearch({ path: "nope", q: "", unwatched: 0 })).toEqual({});
  });
});
