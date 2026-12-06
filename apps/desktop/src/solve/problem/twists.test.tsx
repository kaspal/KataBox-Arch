// N4: a problem's "what if" twists on its Brief.
import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import type { ProblemBrief } from "@/bindings";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

const twist = (locked: boolean, status: string | null) => ({
  id: "url-shortener~ten-x",
  title: "Ten times the traffic",
  title_es: "Diez veces el tráfico",
  title_pt: null,
  brief: locked ? null : "A partner embeds your links.",
  brief_es: locked ? null : "Un socio inserta tus enlaces.",
  brief_pt: null,
  locked,
  status,
});

async function withTwists(locked: boolean, status: string | null) {
  const f = setFakeApi();
  const base = await f.api.problemBrief("url-shortener");
  vi.mocked(f.api.problemBrief).mockImplementation(async (): Promise<ProblemBrief> => ({ ...base, solved: !locked, twists: [twist(locked, status)] }));
  return f;
}

describe("What if… twists (N4)", () => {
  it("are listed locked, with no brief, until the problem is solved", async () => {
    await withTwists(true, null);
    renderApp("/problems/url-shortener");
    const list = await screen.findByTestId("twists");
    expect(screen.getByText("Solve the problem to open its twists.")).toBeInTheDocument();
    expect(within(list).getByText("Ten times the traffic")).toBeInTheDocument();
    expect(within(list).queryByTestId("twist-open")).toBeNull();
  });

  it("open as a problem of their own once solved, and show when a twist is solved", async () => {
    await withTwists(false, "solved");
    renderApp("/problems/url-shortener");
    const list = await screen.findByTestId("twists");
    expect(within(list).getByText("A partner embeds your links.")).toBeInTheDocument();
    expect(within(list).getByTestId("twist-open")).toHaveAttribute("href", "/problems/url-shortener~ten-x");
    expect(within(list).getByText("Solved")).toBeInTheDocument();
  });
});
