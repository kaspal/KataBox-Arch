// F6 (ADR 0032): a katabox-arch:// link (read and checked in Rust) opens its page: the one the app
// started with, and one opened while it runs.
import { describe, expect, it, vi } from "vitest";
import { act, waitFor } from "@testing-library/react";
import { setFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

describe("katabox-arch links", () => {
  it("opens the problem the app was started with", async () => {
    const f = setFakeApi({ settings: { "tour.offered": true }, launchLink: { kind: "problem", id: "url-shortener" } });
    const { history } = renderApp("/");
    await waitFor(() => expect(history.location.pathname).toBe("/problems/url-shortener"));
    expect(f.api.takeLaunchLink).toHaveBeenCalledTimes(1);
  });

  it("opens a lesson from a link opened while the app runs", async () => {
    const f = setFakeApi({ settings: { "tour.offered": true } });
    const { history } = renderApp("/");
    await waitFor(() => expect(f.api.onLink).toHaveBeenCalled());
    expect(history.location.pathname).toBe("/");
    act(() => f.openLink({ kind: "lesson", id: "hello-traffic" }));
    await waitFor(() => expect(history.location.pathname).toBe("/samples/hello-traffic"));
  });
});
