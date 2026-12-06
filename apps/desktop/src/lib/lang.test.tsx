// I4: the content language follows the UI language; Portuguese falls back to English where the
// content has no Portuguese text.
import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { detectUiLang, UI_LANGS } from "@/i18n";
import { contentLang, pick, pickList } from "./lang";
import { FAKE_SAMPLE } from "@/test/fakeSamples";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

describe("content language (I4)", () => {
  it("maps the UI language to a content language", () => {
    expect(UI_LANGS).toEqual(["en", "es", "pt-BR"]);
    expect(contentLang("pt-BR")).toBe("pt");
    expect(contentLang("es")).toBe("es");
    expect(contentLang("en")).toBe("en");
  });

  it("picks Portuguese when present, English otherwise", () => {
    expect(pick("pt", "Hello", "Hola", "Olá")).toBe("Olá");
    expect(pick("pt", "Hello", "Hola", null)).toBe("Hello");
    expect(pick("pt", "Hello", "Hola")).toBe("Hello");
    expect(pick("es", "Hello", "Hola", "Olá")).toBe("Hola");
    expect(pickList("pt", ["a"], ["b"], [])).toEqual(["a"]);
    expect(pickList("pt", ["a"], ["b"], ["c"])).toEqual(["c"]);
  });

  it("detects Portuguese from the system language", () => {
    const spy = vi.spyOn(navigator, "language", "get").mockReturnValue("pt-PT");
    expect(detectUiLang()).toBe("pt-BR");
    spy.mockRestore();
  });

  it("shows the UI in Portuguese and a lesson without Portuguese text in English", async () => {
    setFakeApi({ settings: { ui_lang: "pt-BR", "tour.offered": true } });
    renderApp("/samples/hello-traffic");
    expect(await screen.findByRole("link", { name: /Início/ })).toBeInTheDocument();
    // The fake lesson has no Portuguese: its caption shows in English.
    expect(await screen.findByText("Requests leave the client and reach the server.")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("pt-BR");
  });

  it("ADR 0026: a problem brief reads in Portuguese, and a text without Portuguese in English", async () => {
    setFakeApi({ settings: { ui_lang: "pt-BR", "tour.offered": true } });
    renderApp("/problems/url-shortener");
    const brief = await screen.findByTestId("brief");
    expect(within(brief).getByRole("heading", { name: "Encurtador de URLs" })).toBeInTheDocument();
    const tests = within(brief).getByTestId("tests");
    expect(tests).toHaveTextContent("Um dia normal");
    // The hidden test has no Portuguese name: English.
    expect(tests).toHaveTextContent("Link goes viral");
  });

  it("treats an empty Portuguese text as missing", () => {
    expect(pick("pt", "Hello", "Hola", "")).toBe("Hello");
  });

  it("names a lesson by its Portuguese title where it has one", async () => {
    const api = setFakeApi({ settings: { ui_lang: "pt-BR", "tour.offered": true } });
    vi.mocked(api.api.sample).mockResolvedValue({ ...FAKE_SAMPLE, def: { ...FAKE_SAMPLE.def, title_pt: "Olá, tráfego" } });
    renderApp("/samples/hello-traffic");
    expect(await screen.findByRole("heading", { name: "Olá, tráfego" })).toBeInTheDocument();
  });
});
