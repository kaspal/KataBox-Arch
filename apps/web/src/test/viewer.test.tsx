// M13.3/M13.5: the viewer renders with the shared desktop UI, in every UI language, with named
// controls; a share link opens its design (labels as text); a broken link says why.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { initI18n } from "@/i18n";
import { PrefsProvider } from "@/lib/prefs";
import { shareLink } from "@/lib/share";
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
        <ViewerApp />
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

  it("speaks Portuguese", async () => {
    localStorage.setItem("katabox-arch-web.ui_lang", JSON.stringify("pt-BR"));
    initI18n("pt-BR");
    renderViewer();
    expect(await screen.findByRole("button", { name: /Baixar \.kbarch/ })).toBeInTheDocument();
    initI18n("en");
  });
});
