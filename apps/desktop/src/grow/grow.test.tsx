import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { unnamed } from "@/test/a11y";
import { fakeBlueprint } from "@/test/fakeLessons";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { sizeWords } from "./SystemPage";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

describe("grow a system", () => {
  it("writes the sizes out", () => {
    expect(["100", "10K", "1M", "100M"].map((s) => sizeWords(s, "en"))).toEqual(["100", "10,000", "1 million", "100 million"]);
    expect(sizeWords("10M", "es")).toBe("10 millones");
    expect(sizeWords("10K", "es")).toBe("10\u00a0000");
  });

  it("grows with the slider, the stops, the button and the keys", async () => {
    const x = await fakeBlueprint("link-shortener"), { user } = renderApp("/grow/link-shortener");
    await screen.findByTestId("system");
    const is = (i: number) => {
      expect(screen.getByTestId("size-text")).toHaveTextContent(x.sizes[i]!.title.en);
      expect(within(screen.getByTestId("number-cards")).getAllByRole("definition").map((d) => d.textContent)).toEqual(x.sizes[i]!.metrics.map((m) => m.value.en));
    };
    is(0);
    expect(screen.getByRole("slider")).toHaveAccessibleName("Drag to grow it");
    fireEvent.change(screen.getByRole("slider"), { target: { value: "2" } });
    is(2);
    await user.click(screen.getByTestId("grow-next"));
    is(3);
    await user.click(screen.getByRole("button", { name: "100" }));
    is(0);
    (document.activeElement as HTMLElement).blur();
    await user.keyboard("{ArrowRight}");
    is(1);
    await user.click(screen.getByRole("button", { name: "100 million" }));
    is(4);
    await waitFor(() => expect(vi.mocked(fake().api.markLearning).mock.calls.at(-1)).toEqual(["blueprint", "link-shortener", 4, true, null]));
    expect(unnamed(document.body)).toEqual([]);
  });

  it("opens at the size seen last, and the list says how many were seen", async () => {
    const mark = { kind: "blueprint", id: "link-shortener", step: 2, reached: 3, done_at: null, best: null, updated_at: 1 } as const;
    setFakeApi({ learning: [mark] });
    const { user } = renderApp("/grow");
    const card = await screen.findByTestId("system-card");
    expect(card).toHaveTextContent("4 of 5 sizes seen");
    await user.click(card);
    await waitFor(() => expect(screen.getByRole("slider")).toHaveValue("2"));
  });
});
