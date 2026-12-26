import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";
import { useEditor } from "@/solve/store";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const fake = useFakeApi();

describe("the Component Guide", () => {
  it("the index groups entries, searches, and leads to an entry", async () => {
    const { user, history } = renderApp("/guide");
    expect(await screen.findByRole("heading", { name: "Component Guide" })).toBeInTheDocument();
    expect(await screen.findByTestId("guide-progress")).toHaveTextContent("0 of 2 read");
    const start = screen.getByTestId("start-here");
    expect(within(start).getByRole("link", { name: /Cache/ })).toBeInTheDocument();
    expect(within(start).getByRole("link", { name: /Load Balancer/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Clients & Edge" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Data" })).toBeInTheDocument();
    expect(screen.getAllByTestId("guide-tile")).toHaveLength(2);
    await user.type(screen.getByRole("searchbox", { name: "Search the Guide" }), "memory");
    expect(screen.getAllByTestId("guide-tile")).toHaveLength(1);
    expect(unnamed(document.body)).toEqual([]);
    await user.click(screen.getByTestId("guide-tile"));
    await waitFor(() => expect(history.location.pathname).toBe("/guide/cache"));
  });

  it("an entry shows the registry's numbers per product, pitfalls and practice, and can be marked read", async () => {
    const { user, history } = renderApp("/guide/cache");
    const entry = await screen.findByTestId("guide-entry");
    expect(within(entry).getByRole("heading", { level: 1, name: "Cache" })).toBeInTheDocument();
    expect(entry).toHaveTextContent("A fast, in-memory copy of the data you read most.");
    expect(within(entry).getByText("hot").tagName).toBe("STRONG");
    // In the simulator: five flavours wrap into compact rows (U7), values from the registry fixture.
    const sim = within(entry).getByTestId("sim-table");
    const rows = within(sim).getAllByTestId("sim-row");
    expect(rows[0]).toHaveTextContent("Memory");
    expect(rows[0]).toHaveTextContent("2 GB");
    expect(rows[1]).toHaveTextContent("Parallel work per node");
    expect(within(rows[1]!).getAllByTestId("sim-value").map((c) => c.textContent)).toEqual(["Redis1", "Memcached4", "Valkey1", "Dragonfly8", "Hazelcast8"]);
    expect(rows[2]).toHaveTextContent("$12.2 per GB a month");
    // One product at a time, or all side by side.
    const products = within(entry).getByRole("region", { name: "Which product?" });
    expect(within(products).getByRole("button", { name: "Redis" })).toHaveAttribute("aria-pressed", "true");
    expect(products).not.toHaveTextContent("Multi-threaded");
    await user.click(within(products).getByRole("button", { name: "Memcached" }));
    expect(within(products).getByTestId("product-facts")).toHaveTextContent("Multi-threaded");
    expect(within(entry).getAllByTestId("key-number")[1]).toHaveTextContent(/^Parallel work per node.*4$/);
    await user.click(within(products).getByRole("button", { name: "Side by side" }));
    expect(within(products).getByTestId("flavours-compared")).toHaveTextContent("Multi-threaded");
    // Seen in (the pitfall) and Practice it both link to the problem.
    await waitFor(() => expect(within(entry).getAllByRole("link", { name: /^URL Shortener/ })).toHaveLength(2));
    expect(within(entry).getByTestId("interview-tip")).toHaveTextContent("Say what you cache and for how long.");
    expect(entry).toHaveTextContent("https://redis.io/docs/latest/");
    expect(unnamed(entry)).toEqual([]);

    await user.click(within(entry).getByRole("button", { name: "Mark as read" }));
    expect(await within(entry).findByRole("button", { name: "Read" })).toHaveAttribute("aria-pressed", "true");
    expect(fake().api.setGuideRead).toHaveBeenCalledWith("cache", true);
    await user.click(within(entry).getByRole("link", { name: "App Server" }));
    await waitFor(() => expect(history.location.pathname).toBe("/guide/app"));
    act(() => void history.push("/guide"));
    expect(await screen.findByTestId("guide-progress")).toHaveTextContent("1 of 2 read");
  });

  it("an entry with a concept card shows its states at work, with the simulator's traffic", async () => {
    renderApp("/guide/cache");
    const stage = await screen.findByTestId("concept-player");
    expect(within(stage).getAllByTestId("concept-state")[0]).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(fake().runs).toBe(1));
    expect(within(stage).getAllByTestId("diagram-part").length).toBeGreaterThan(1);
    // Right and left go through the states, as in a lesson; the last one stays the last.
    const states = within(stage).getAllByTestId("concept-state"), last = states.length - 1;
    for (let i = 0; i <= last; i++) fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(states[last]).toHaveAttribute("aria-pressed", "true");
    // Every state was looked at: the concept counts as played (learning paths).
    await waitFor(() => expect(fake().api.setConceptPlayed).toHaveBeenCalledWith("cache"));
    expect(unnamed(stage)).toEqual([]);
  });

  it("an entry without a concept card shows none", async () => {
    renderApp("/guide/lb");
    await screen.findByTestId("guide-entry");
    expect(screen.queryByTestId("concept-player")).toBeNull();
  });

  it("an unknown kind says the Guide is unavailable", async () => {
    renderApp("/guide/dns");
    expect(await screen.findByText("The Guide is unavailable")).toBeInTheDocument();
  });
});

describe("the Guide from the editor", () => {
  it("the library's quick look shows the entry in short and opens it", async () => {
    const { user, history } = renderApp("/sandbox");
    await user.click(await screen.findByRole("button", { name: "About Cache" }));
    const look = await screen.findByTestId("quick-look-entry");
    expect(look).toHaveTextContent("A fast, in-memory copy of the data you read most.");
    expect(look).toHaveTextContent("Reads far outnumber writes");
    expect(look).toHaveTextContent("Watch for: A popular key expires");
    await user.click(within(look).getByRole("link", { name: "Open in Guide" }));
    await waitFor(() => expect(history.location.pathname).toBe("/guide/cache"));
  });

  it("the Inspector's Read more opens the entry at In the simulator", async () => {
    const { user, history } = renderApp("/sandbox");
    await screen.findByTestId("canvas");
    act(() => {
      const s = useEditor.getState();
      s.load(
        {
          schema_version: 2,
          id: "d",
          name: "D",
          problem_id: null,
          nodes: [{ id: "c1", kind: "cache", flavour: "redis", label: "", position: { x: 0, y: 0 }, props: {}, group_id: null }],
          edges: [],
          groups: [],
          notes: [],
          viewport: { x: 0, y: 0, zoom: 1 },
        },
        null,
      );
      useEditor.getState().setSelection(["c1"]);
    });
    await user.click(await screen.findByRole("link", { name: "Read more" }));
    await waitFor(() => expect(history.location.pathname).toBe("/guide/cache"));
    expect(history.location.search).toContain("section=sim");
    expect(await screen.findByTestId("sim-table")).toBeInTheDocument();
  });

  it("Ctrl+K finds Guide entries", async () => {
    const { user, history } = renderApp("/");
    await screen.findByTestId("home-samples");
    await user.keyboard("{Control>}k{/Control}");
    await user.type(await screen.findByRole("combobox"), "guide cache");
    await user.click(await screen.findByRole("option", { name: "Guide: Cache" }));
    await waitFor(() => expect(history.location.pathname).toBe("/guide/cache"));
  });
});
