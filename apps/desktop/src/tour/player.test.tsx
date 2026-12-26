import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { ONE } from "@/test/fakeSamples";
import { useEditor } from "@/solve/store";
import { isActive, useRun } from "@/solve/run/runStore";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const fake = useFakeApi();

describe("the sample gallery and the player", () => {
  it("lists samples and plays one step by step, with traffic, captions and callouts", async () => {
    const { user, history } = renderApp("/samples");
    const card = await screen.findByTestId("sample-card");
    expect(card).toHaveTextContent("Hello, Traffic");
    expect(card).toHaveTextContent("2 steps");
    expect(card).toHaveTextContent("The first-run tour");
    await user.click(card);
    await waitFor(() => expect(history.location.pathname).toBe("/samples/hello-traffic"));

    const player = await screen.findByTestId("player");
    expect(within(player).getByRole("heading", { name: "Hello, Traffic" })).toBeInTheDocument();
    expect(screen.getByTestId("step-counter")).toHaveTextContent("step 1 of 2");
    expect(screen.getByTestId("caption")).toHaveTextContent("One server");
    expect(screen.getByTestId("caption")).toHaveTextContent("Requests leave the client and reach the server.");
    expect(screen.getByTestId("callout")).toHaveTextContent("p95 latency");
    expect(screen.getByTestId("callout")).toHaveTextContent("420 ms");
    // Step 1 plays the Sandbox spike from 18 s on its design.
    await waitFor(() => expect(fake().runs).toBe(1));
    const [design1, opts1] = vi.mocked(fake().api.startRun).mock.calls[0];
    expect(design1.id).toBe("hello-one");
    expect(opts1).toMatchObject({ preset: "spike", problem: null, startS: 18, speed: 1 });
    // Players open in Iso; the step's focus is in the light in both views.
    const picture = screen.getByTestId("story-picture"), lit = () => within(picture).getAllByTestId("diagram-part").map((p) => p.dataset.lit);
    expect(within(picture).getByRole("img", { name: "One server" }).parentElement).toHaveAttribute("data-view", "iso");
    expect(lit()).toEqual(["false", "true"]);
    await user.click(screen.getByRole("radio", { name: "2D" }));
    expect(within(picture).getByRole("img", { name: "One server" }).parentElement).toHaveAttribute("data-view", "2d");
    expect(lit()).toEqual(["false", "true"]);

    await user.click(screen.getByRole("button", { name: "Next: Share the load" }));
    expect(screen.getByTestId("step-counter")).toHaveTextContent("step 2 of 2");
    expect(screen.getByTestId("callout")).toHaveTextContent("18 ms");
    expect(within(screen.getByTestId("callout")).getByLabelText("Before: 420 ms")).toBeInTheDocument();
    await waitFor(() => expect(fake().runs).toBe(2));
    const [design2, opts2] = vi.mocked(fake().api.startRun).mock.calls[1];
    expect(design2.id).toBe("hello-two");
    expect(opts2).toMatchObject({ problem: { problem_id: "url-shortener", test_id: "normal" }, startS: 0, speed: 2 });
    expect(screen.getByRole("button", { name: "The end" })).toBeDisabled();
    // Reaching the last step marks the lesson played (learning paths, progress).
    await waitFor(() => expect(fake().api.setSamplePlayed).toHaveBeenCalledWith("hello-traffic"));

    // Back with the dots or the keyboard; Replay starts the step's run again.
    await user.click(screen.getByRole("button", { name: "Step 1: One server" }));
    expect(screen.getByTestId("step-counter")).toHaveTextContent("step 1 of 2");
    await user.keyboard("{ArrowRight}");
    expect(screen.getByTestId("step-counter")).toHaveTextContent("step 2 of 2");
    const before = fake().runs;
    await user.click(screen.getByRole("button", { name: "Replay step" }));
    await waitFor(() => expect(fake().runs).toBe(before + 1));
    expect(unnamed(player)).toEqual([]);

    // Leaving the player stops its run and gives back the run settings it changed.
    act(() => void history.push("/"));
    await waitFor(() => expect(isActive(useRun.getState().status)).toBe(false));
    expect(useRun.getState()).toMatchObject({ preset: "normal", problemTest: null, speed: 1 });
  });

  it("Try it yourself copies the step's design into the Sandbox", async () => {
    const { user, history } = renderApp("/samples/hello-traffic");
    await screen.findByTestId("player");
    await user.click(screen.getByRole("button", { name: "Try it yourself" }));
    await waitFor(() => expect(history.location.pathname).toBe("/sandbox"));
    const doc = useEditor.getState().doc;
    expect(doc.name).toBe("Hello, Traffic (my copy)");
    expect(doc.problem_id).toBeNull();
    expect(doc.nodes).toHaveLength(ONE.nodes.length);
    expect(doc.nodes.map((n) => n.id)).not.toContain("app");
    expect(doc.id).not.toBe(ONE.id);
  });

  it("an unknown sample says so", async () => {
    renderApp("/samples/nope");
    expect(await screen.findByText("Samples are unavailable")).toBeInTheDocument();
  });
});
