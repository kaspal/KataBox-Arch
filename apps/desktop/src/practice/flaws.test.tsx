import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const fake = useFakeApi();

describe("Find the flaw", () => {
  it("lists the drills with their kinds and status, each opening as a problem", async () => {
    renderApp("/flaws");
    expect(await screen.findByRole("heading", { name: "Find the flaw" })).toBeInTheDocument();
    const rows = await screen.findAllByTestId("flaw-row");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("A cache that never forgets");
    expect(rows[0]).toHaveTextContent("Cache");
    expect(rows[0]).toHaveTextContent("To fix");
    expect(rows[1]).toHaveTextContent("Fixed");
    expect(rows[0]).toHaveAttribute("href", expect.stringContaining("/problems/flaw--cache-no-ttl"));
    expect(screen.getByTestId("flaws-progress")).toHaveTextContent("1 of 3 fixed");
    expect(within(screen.getByTestId("flaw-list")).getAllByRole("link")).toHaveLength(3);
    // A "Which one?" opens on its own page, and its row does not name the part.
    expect(rows[2]).toHaveAttribute("href", expect.stringContaining("/flaws/one-front-door"));
    expect(rows[2]).toHaveTextContent("Which one?");
    expect(rows[2]).toHaveTextContent("To find");
    expect(rows[2]).not.toHaveTextContent("Load balancer");
    expect(unnamed(document.body)).toEqual([]);
  });
});

describe("Which one?", () => {
  const part = async (id: string) => (await screen.findAllByTestId("which-part")).find((b) => b.dataset.part === id)!;

  it("switches off what is picked, in a run of its own, until the one part is found", async () => {
    const user = userEvent.setup();
    renderApp("/flaws/one-front-door");
    expect(await screen.findByRole("heading", { name: "One front door" })).toBeInTheDocument();
    expect(screen.getByTestId("which-said")).toHaveTextContent("Follow one request from the left.");
    expect(screen.getByTestId("which-caption")).toHaveTextContent("no part is more than 10.6% busy");
    expect(screen.getByTestId("which-again")).toBeDisabled();
    await waitFor(() => expect(vi.mocked(fake().api.startRun).mock.lastCall![1]).toMatchObject({ loss: { problem_id: "flaw--one-front-door", part: null } }));

    await user.click(await part("app-1"));
    await waitFor(() => expect(screen.getByTestId("which-said")).toHaveTextContent("Not this one"));
    expect(await part("app-1")).toHaveTextContent("0.9% fail");
    expect(screen.queryByTestId("which-mend")).toBeNull();
    await waitFor(() => expect(vi.mocked(fake().api.startRun).mock.lastCall![1]).toMatchObject({ loss: { part: "app-1" }, startS: 17 }));

    await user.click(await part("lb"));
    await waitFor(() => expect(screen.getByTestId("which-said")).toHaveTextContent("Found it"));
    expect(screen.getByTestId("which-failed")).toHaveTextContent("66.6%");
    expect(screen.getByTestId("which-caption")).toHaveTextContent("Switched off after 20 seconds");
    expect(screen.getByTestId("which-editor")).toHaveAttribute("href", expect.stringContaining("/problems/flaw--one-front-door"));
    expect(unnamed(document.body)).toEqual([]);

    await user.click(screen.getByTestId("which-again"));
    expect(screen.getByTestId("which-said")).toHaveTextContent("Follow one request from the left.");
    expect(await part("lb")).not.toHaveTextContent("fail");
  });

  it("repairs it with one button: the repaired design is handed in, and can be taken back", async () => {
    const user = userEvent.setup();
    renderApp("/flaws/one-front-door");
    await user.click(await part("lb"));
    await user.click(await screen.findByTestId("which-mend"));
    expect(screen.getByTestId("which-said")).toHaveTextContent("Now 1.7% fail instead of 66.6%, for $25 a month more.");
    expect(screen.getByTestId("which-cost")).toHaveTextContent("$850");
    expect(fake().api.submitDesign).toHaveBeenCalledWith("flaw--one-front-door", expect.objectContaining({ id: "mended" }), expect.any(String));
    await waitFor(() => expect(vi.mocked(fake().api.startRun).mock.lastCall![0]).toMatchObject({ id: "mended" }));
    await user.click(screen.getByTestId("which-undo"));
    expect(screen.getByTestId("which-failed")).toHaveTextContent("66.6%");
  });

  it("says when a drill has nothing to pick", async () => {
    renderApp("/flaws/cache-no-ttl");
    expect(await screen.findByText("Find the flaw", { selector: "h1" })).toBeInTheDocument();
    expect(screen.queryByTestId("which-part")).toBeNull();
  });

  it("speaks the reader's language", async () => {
    setFakeApi({ settings: { ui_lang: "pt-BR" } });
    renderApp("/flaws/one-front-door");
    expect(await screen.findByRole("heading", { name: "Uma única porta de entrada" })).toBeInTheDocument();
    expect(await part("lb")).toHaveTextContent("Load balancer (pt)");
  });
});
