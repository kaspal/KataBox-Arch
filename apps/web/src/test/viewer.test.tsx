// M13.3/M13.5: the viewer renders with the shared desktop UI, in every UI language, with named
// controls; a share link opens its design (labels as text); a broken link says why.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { initI18n } from "@/i18n";
import { unnamed as namedCheck } from "@/test/a11y";
import { PrefsProvider } from "@/lib/prefs";
import { readShareLink, shareLink } from "@/lib/share";
import { useEditor } from "@/solve/store";
import { initSync } from "@web/wasm/ka_web";
import { ViewerApp } from "@web/ViewerApp";

initSync({ module: readFileSync(path.resolve(import.meta.dirname, "../wasm/ka_web_bg.wasm")) });

function unnamed(root: ParentNode): string[] {
  return [...root.querySelectorAll("button, select, input, [role=switch]")]
    .filter((el) => !(el.getAttribute("aria-label") || el.textContent?.trim() || el.closest("label")))
    .map((el) => el.outerHTML.slice(0, 80));
}

function renderViewer() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <PrefsProvider>
        <TooltipProvider>
          <ViewerApp />
        </TooltipProvider>
      </PrefsProvider>
    </QueryClientProvider>,
  );
}

describe("the web viewer", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("opens the first lesson's design, with the gallery and named controls", async () => {
    initI18n("en");
    renderViewer();
    const viewer = await screen.findByTestId("web-viewer");
    await waitFor(() => expect(screen.getByTestId("web-design-name")).not.toHaveTextContent(/^$/));
    expect(within(viewer).getAllByRole("option").length).toBeGreaterThan(30);
    expect(screen.getByTestId("web-download")).toBeEnabled();
    expect(screen.getByTestId("web-cards")).toBeInTheDocument();
    expect(unnamed(viewer)).toEqual([]);
  });

  it("opens a share link, showing labels as text", async () => {
    initI18n("en");
    const design = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../../../../content/samples/hello-traffic/one-server.kbarch"), "utf8"));
    design.nodes[0].label = "<b onclick=alert(1)>Shop</b>";
    const link = await shareLink(JSON.stringify(design), "http://localhost/");
    window.history.replaceState(null, "", `/${link.slice(link.indexOf("#"))}`);
    renderViewer();
    const cards = await screen.findByTestId("web-cards");
    expect(cards).toHaveTextContent("<b onclick=alert(1)>Shop</b>");
    expect(cards.querySelector("b")).toBeNull();
  });

  it("says why a broken link can't open", async () => {
    localStorage.setItem("katabox-arch-web.ui_lang", JSON.stringify("es"));
    initI18n("es");
    window.history.replaceState(null, "", "/#v1.AAAA");
    renderViewer();
    expect(await screen.findByTestId("web-error")).toHaveTextContent("Este enlace está dañado");
  });

  it("edits a design with the library, canvas and inspector, and shares it again (F5)", async () => {
    initI18n("en");
    const copied: string[] = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (s: string) => void copied.push(s) } });
    renderViewer();
    const viewer = await screen.findByTestId("web-viewer");
    await waitFor(() => expect(screen.getByTestId("web-design-name")).not.toHaveTextContent(/^$/));
    const before = useEditor.getState().doc.nodes.length;
    fireEvent.click(screen.getByTestId("web-edit"));
    const library = await screen.findByTestId("web-library");
    expect(screen.getByTestId("web-inspector")).toBeInTheDocument();
    // No Guide in the web: its links are gone.
    expect(within(viewer).queryByText("Learn more")).toBeNull();
    // Add a card from the library (a double click): the canvas asks for the flavour, then places and selects it.
    fireEvent.doubleClick(within(library).getByRole("button", { name: /^Cache/ }));
    const picker = await screen.findByTestId("floating-picker");
    fireEvent.click(within(picker).getAllByRole("option")[0]!);
    await waitFor(() => expect(useEditor.getState().doc.nodes.length).toBe(before + 1));
    // Rename it in the inspector.
    const label = await within(screen.getByTestId("web-inspector")).findByLabelText("Label");
    fireEvent.change(label, { target: { value: "Edge cache" } });
    fireEvent.blur(label);
    // The inspector names its fields with <label for>: the desktop's check reads those.
    expect(namedCheck(viewer)).toEqual([]);
    // A new link carries the edited design, and the address bar shows it.
    fireEvent.click(screen.getByTestId("web-share"));
    await waitFor(() => expect(copied).toHaveLength(1));
    expect(screen.getByTestId("web-share")).toHaveTextContent("Link copied");
    expect(window.location.hash.startsWith("#v1.")).toBe(true);
    expect(copied[0]!.endsWith(window.location.hash)).toBe(true);
    const shared = JSON.parse(await readShareLink(copied[0]!));
    expect(shared.nodes).toHaveLength(before + 1);
    expect(shared.nodes.some((n: { label: string }) => n.label === "Edge cache")).toBe(true);
  });

  it("speaks Portuguese", async () => {
    localStorage.setItem("katabox-arch-web.ui_lang", JSON.stringify("pt-BR"));
    initI18n("pt-BR");
    renderViewer();
    expect(await screen.findByRole("button", { name: /Baixar \.kbarch/ })).toBeInTheDocument();
    initI18n("en");
  });
});
