import { expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderApp } from "@/test/renderApp";
import { useFakeApi } from "@/test/mockApi";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const build = vi.hoisted(() => ({ PREVIEW: null as string | null, APP_TITLE: "KataBox Arch" }));
vi.mock("@/lib/build", () => build);
useFakeApi();

it("shows the PREVIEW badge and its own version in KataBox Arch Preview only", async () => {
  const { unmount } = renderApp("/settings?section=about");
  const real = (await screen.findByTestId("about-version")).textContent;
  expect(screen.queryByTestId("preview-badge")).toBeNull();
  unmount();
  build.PREVIEW = "1.0.0-preview.2";
  renderApp("/settings?section=about");
  expect(await screen.findByTestId("preview-badge")).toHaveTextContent("PREVIEW");
  expect(await screen.findByTestId("about-version")).toHaveTextContent("1.0.0-preview.2");
  expect(real).not.toContain("preview");
});
