// Learn (D8): one thing to continue with, and a way to everything that teaches. Home's hero.
import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { heroDiagram, HERO_STATES } from "@/pages/Home";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { FAKE_DAILY } from "@/test/fakeApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();
afterEach(() => localStorage.clear());

describe("Learn", () => {
  it("leads to every page that teaches, with how far you are", async () => {
    setFakeApi({ daily: FAKE_DAILY });
    const { user, history } = renderApp("/learn");
    const page = await screen.findByTestId("learn");
    for (const [name, href] of [
      [/^Daily kata/, "/daily"],
      [/^Review/, "/review"],
      [/^Due for a re-solve/, "/progress"],
      [/^Find the flaw/, "/flaws"],
      [/^Outage replays/, "/replays"],
      [/^Game days/, "/gameday"],
      [/^Estimation drills/, "/estimate"],
      [/^Component Guide/, "/guide"],
      [/^Parts at work/, "/guide/parts-at-work"],
      [/^Patterns/, "/patterns"],
      [/^Numbers cheat sheet/, "/numbers"],
      [/^Glossary/, "/glossary"],
      [/^All paths/, "/paths"],
    ] as const)
      expect(await within(page).findByRole("link", { name })).toHaveAttribute("href", href);
    expect(within(page).getByRole("link", { name: /^Daily kata/ })).toHaveTextContent("0/3");
    expect(within(page).getByTestId("learn-decide").querySelectorAll("a").length).toBeGreaterThan(0);
    const paths = within(page).getAllByTestId("learn-path");
    expect(paths[0]).toHaveTextContent("Foundations");
    expect(within(paths[0]!).getByRole("progressbar")).toHaveAttribute("aria-valuemax", "3");
    expect(unnamed(document.body)).toEqual([]);
    await user.click(within(page).getByRole("link", { name: /^Find the flaw/ }));
    expect(history.location.pathname).toBe("/flaws");
    // The rail still says where you are.
    expect(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Learn" })).toHaveAttribute("aria-current", "true");
  });

  it("continues with the followed path's next step", async () => {
    setFakeApi({ settings: { "paths.active": "foundations" } });
    renderApp("/learn");
    const next = await screen.findByTestId("learn-continue");
    expect(next).toHaveTextContent("Foundations, step 1 of 3");
    expect(within(next).getByTestId("learn-go")).toHaveAttribute("href", "/guide/cache");
  });

  it("without a path or a story it continues with the next problem", async () => {
    setFakeApi();
    renderApp("/learn");
    expect(await screen.findByTestId("learn-go")).toHaveAttribute("href", expect.stringContaining("/problems/"));
  });
});

describe("Home's hero", () => {
  it("shows a system in three states, without a number, and stays on the one you pick", async () => {
    const { user } = renderApp("/");
    const hero = await screen.findByTestId("home-hero");
    expect(within(hero).getByRole("button", { name: "Normal traffic" })).toHaveAttribute("aria-pressed", "true");
    await user.click(within(hero).getByRole("button", { name: "A server dies" }));
    await waitFor(() => expect(within(hero).getByRole("img", { name: /A server dies/ })).toBeInTheDocument());
    const tag = { down: "down", busy: "busy", copies: "more" };
    const [normal, dead, scaled] = HERO_STATES.map((s) => heroDiagram(s, (k) => k, tag));
    expect(normal!.tags).toEqual([]);
    expect(dead!.parts.filter((p) => p.state === "dead")).toHaveLength(1);
    // Nothing is sent to a dead server.
    expect(dead!.wires.filter((w) => w.to === "web-2" || w.from === "web-2").every((w) => w.rate === 0)).toBe(true);
    expect(scaled!.parts.filter((p) => p.kind === "app")).toHaveLength(3);
  });

  it("the search box opens the search", async () => {
    const { user } = renderApp("/");
    await user.click(await screen.findByTestId("home-search"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});
