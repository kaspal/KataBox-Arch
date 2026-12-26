// Parts at work: twelve small designs the editor would accept, in words for every state.
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import type { Registry } from "@/bindings";
import { WORKS } from "@/guide/atWork";
import fixture from "@/test/fixtures/registry.json";
import { unnamed } from "@/test/a11y";
import { useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { makeWiring } from "@/solve/wiring";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

describe("Parts at work", () => {
  it("uses only wires the editor allows, between parts that are there", () => {
    const { allowed } = makeWiring(fixture.registry as unknown as Registry), wrong: string[] = [];
    for (const work of WORKS)
      for (const s of work.states)
        for (const w of s.wires) {
          const from = s.parts.find((p) => p.id === w.from)!, to = s.parts.find((p) => p.id === w.to)!;
          if (!allowed(from.kind, to.kind).includes(w.protocol)) wrong.push(`${work.id}: ${from.kind} → ${to.kind} as ${w.protocol} (allowed: ${allowed(from.kind, to.kind)})`);
        }
    expect(wrong).toEqual([]);
    expect(WORKS).toHaveLength(12);
  });

  it("shows the twelve; a state can be chosen, and a title opens the part's page", async () => {
    const { user, history } = renderApp("/guide");
    await user.click(await screen.findByRole("link", { name: "Parts at work" }));
    const cards = within(await screen.findByTestId("parts-at-work")).getAllByTestId("work-card");
    expect(cards).toHaveLength(12);
    expect(within(cards[0]!).getByRole("img")).toHaveAccessibleName(/Load balancer at work/);
    const dies = within(cards[0]!).getByRole("button", { name: "A server dies" });
    await user.click(dies);
    expect(dies).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("radio", { name: "2D" }));
    expect(within(cards[0]!).getByRole("img").parentElement).toHaveAttribute("data-view", "2d");
    expect(unnamed(document.body)).toEqual([]);
    await user.click(within(cards[1]!).getByRole("link", { name: "Cache" }));
    await waitFor(() => expect(history.location.pathname).toBe("/guide/cache"));
  });
});
