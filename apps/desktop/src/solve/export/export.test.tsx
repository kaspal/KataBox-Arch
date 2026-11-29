import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { SHARE_BASE, readShareLink } from "@/lib/share";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const fake = useFakeApi();

describe("the Export menu", () => {
  it("copies the design as Mermaid with names in the user's language, and saves it through Rust", async () => {
    const { user } = renderApp("/sandbox");
    await user.click(await screen.findByTestId("export-menu"));
    await user.click(await screen.findByRole("menuitem", { name: "Copy as Mermaid" }));
    // user-event stands in for the clipboard: read back what was written.
    await waitFor(async () => expect(await navigator.clipboard.readText()).toBe("flowchart LR\n"));
    const [, names] = vi.mocked(fake().api.mermaidText).mock.calls[0]!;
    expect(names["kind.app"]).toBe("App Server");
    expect(names["protocol.http"]).toBe("HTTP");
    expect(names["group.region"]).toBe("Region");
    expect(await screen.findByText("Mermaid diagram copied.")).toBeInTheDocument();
    await user.click(screen.getByTestId("export-menu"));
    await user.click(await screen.findByRole("menuitem", { name: "Save as Mermaid…" }));
    await waitFor(() => expect(fake().api.saveMermaid).toHaveBeenCalled());
    expect(vi.mocked(fake().api.saveMermaid).mock.calls[0]![2]).toMatch(/\.mmd$/);
  });

  it("copies a share link the web viewer opens (A7/M13.4)", async () => {
    const { user } = renderApp("/sandbox");
    await user.click(await screen.findByTestId("export-menu"));
    await user.click(await screen.findByTestId("export-share-link"));
    // user-event's clipboard stub holds what the app copied.
    await waitFor(async () => expect(await navigator.clipboard.readText()).toContain("#v1."));
    const link = await navigator.clipboard.readText();
    expect(link.startsWith(`${SHARE_BASE}#v1.`)).toBe(true);
    // The link decodes back to the design Rust gave.
    expect(JSON.parse(await readShareLink(link)).nodes).toEqual(expect.any(Array));
  });

  it("shows the link to copy by hand when there is no clipboard", async () => {
    const { user } = renderApp("/sandbox");
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    await user.click(await screen.findByTestId("export-menu"));
    await user.click(await screen.findByTestId("export-share-link"));
    expect(await screen.findByTestId("notice")).toHaveTextContent(SHARE_BASE);
  });

  it("saves the design as an SVG image through Rust", async () => {
    const { user } = renderApp("/sandbox");
    await user.click(await screen.findByTestId("export-menu"));
    await user.click(await screen.findByRole("menuitem", { name: "Save as SVG image…" }));
    await waitFor(() => expect(fake().api.saveExport).toHaveBeenCalled());
    const [format, bytes, name] = vi.mocked(fake().api.saveExport).mock.calls[0]!;
    expect(format).toBe("svg");
    expect(new TextDecoder().decode(bytes)).toMatch(/^<svg xmlns/);
    expect(name).toMatch(/\.svg$/);
  });
});