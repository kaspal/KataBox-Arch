import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const fake = useFakeApi();

describe("Related in KataBox", () => {
  it("lists the KataBox topics and problems behind a page, each opening in KataBox (I5)", async () => {
    const { user } = renderApp("/problems/url-shortener");
    const box = await screen.findByTestId("katabox-links");
    expect(within(box).getByRole("heading", { name: "Related in KataBox" })).toBeInTheDocument();
    expect(box).toHaveTextContent("LRU cacheLearn topic");
    expect(box).toHaveTextContent("League RankProblem");
    expect(fake().api.kataboxLinks).toHaveBeenCalledWith("problem:url-shortener");
    // Each title is a button; Rust builds the katabox:// URL from the page's own link.
    const open = within(box).getByRole("button", { name: "Open “LRU cache” in KataBox" });
    await user.click(open);
    expect(fake().api.openInKatabox).toHaveBeenCalledWith("problem:url-shortener", "learn", expect.any(String));
    expect(within(box).queryByRole("alert")).toBeNull();
    expect(unnamed(box)).toEqual([]);
  });

  it("says when KataBox isn't installed", async () => {
    setFakeApi({ kataboxMissing: true });
    const { user } = renderApp("/problems/url-shortener");
    const box = await screen.findByTestId("katabox-links");
    await user.click(within(box).getAllByTestId("katabox-open")[0]!);
    await waitFor(() => expect(within(box).getByRole("alert")).toHaveTextContent("KataBox isn't installed"));
  });
});
