import { afterEach, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
vi.mock("@/pages/Settings", async (orig) => ({ ...(await orig<typeof import("@/pages/Settings")>()), Settings: () => {
  if (broken.on) throw new Error("a part of the page is missing");
  return <p>Settings again</p>;
} }));
const broken = vi.hoisted(() => ({ on: false }));
useFakeApi();
afterEach(() => vi.restoreAllMocks());

it("says so when an address has no page, and leads Home", async () => {
  setFakeApi({});
  const { user, history } = renderApp("/nowhere/at-all");
  expect(await screen.findByTestId("not-found")).toHaveTextContent("There is no page here");
  await user.click(screen.getByRole("link", { name: "Go to Home" }));
  expect(history.location.pathname).toBe("/");
});

it("keeps the app around a page that failed, and tries it again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  broken.on = true;
  const { user } = renderApp("/settings");
  expect(await screen.findByTestId("page-broken")).toHaveTextContent("a part of the page is missing");
  expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
  broken.on = false;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Settings again")).toBeInTheDocument();
});
