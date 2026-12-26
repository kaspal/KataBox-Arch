// U3: Settings like KataBox's. One section at a time, the section in the route; the search finds
// settings across sections; Data exports, imports (preview, then merge) and backs up; About
// shows the version, content, data folder, notices, addresses, shortcuts and diagnostics.
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { unnamed } from "@/test/a11y";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

describe("Settings sections (U3)", () => {
  it("shows only the chosen section and puts it in the route", async () => {
    const { user, history } = renderApp("/settings");
    expect(await screen.findByTestId("settings-appearance")).toBeInTheDocument();
    expect(screen.queryByTestId("settings-canvas")).toBeNull();
    expect(screen.getByTestId("settings-nav-appearance")).toHaveAttribute("aria-current", "page");
    for (const id of ["appearance", "canvas", "simulation", "language", "packs", "data", "about"]) {
      expect(screen.getByTestId(`settings-nav-${id}`)).toBeInTheDocument();
    }

    await user.click(screen.getByTestId("settings-nav-canvas"));
    expect(await screen.findByTestId("settings-canvas")).toBeInTheDocument();
    expect(screen.queryByTestId("settings-appearance")).toBeNull();
    expect(history.location.search).toContain("section=canvas");
    expect(screen.getByTestId("settings-nav-canvas")).toHaveAttribute("aria-current", "page");
  });

  it("opens the section named in the route; an unknown one falls back to Appearance", async () => {
    renderApp("/settings?section=about");
    expect(await screen.findByTestId("settings-about")).toBeInTheDocument();
    expect(screen.queryByTestId("settings-appearance")).toBeNull();
  });

  it("an unknown section falls back to Appearance", async () => {
    renderApp("/settings?section=nope");
    expect(await screen.findByTestId("settings-appearance")).toBeInTheDocument();
  });

  it("search filters sections and settings across the page, accents ignored", async () => {
    const { user } = renderApp("/settings");
    const box = await screen.findByRole("searchbox", { name: "Search settings…" });
    await user.type(box, "backup");
    expect(screen.getByTestId("settings-data")).toBeInTheDocument();
    expect(screen.queryByTestId("settings-appearance")).toBeNull();
    // The nav lists only the matching sections.
    expect(screen.queryByTestId("settings-nav-canvas")).toBeNull();
    // Picking a section clears the search and opens it.
    await user.click(screen.getByTestId("settings-nav-data"));
    expect(box).toHaveValue("");
    await user.type(box, "zzzz");
    expect(screen.getByTestId("settings-no-match")).toHaveTextContent("No setting matches.");
  });
});

describe("Settings → Data (U3)", () => {
  it("exports, then previews and applies an import", async () => {
    const { user } = renderApp("/settings?section=data");
    const section = await screen.findByTestId("settings-data");
    await user.click(within(section).getByRole("button", { name: "Export progress…" }));
    expect(await screen.findByTestId("data-notice")).toHaveTextContent("Exported 13 records.");

    await user.click(within(section).getByRole("button", { name: "Import progress…" }));
    const dialog = await screen.findByTestId("import-preview");
    expect(dialog).toHaveTextContent("Submissions");
    expect(dialog).toHaveTextContent("1 record is already here: the newer one will be kept.");
    expect(dialog).not.toHaveTextContent("Runs");
    await user.click(within(dialog).getByRole("button", { name: "Import" }));
    await waitFor(() => expect(fake().api.importApply).toHaveBeenCalledWith(3));
    expect(await screen.findByTestId("data-notice")).toHaveTextContent("Imported: 3 added, 1 updated, 1 already up to date.");
  });

  it("cancelling the preview drops the pending import; a bad file says so by its code", async () => {
    const { user } = renderApp("/settings?section=data");
    await user.click(await screen.findByRole("button", { name: "Import progress…" }));
    const dialog = await screen.findByTestId("import-preview");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(fake().api.importCancel).toHaveBeenCalledWith(3));
    expect(fake().api.importApply).not.toHaveBeenCalled();
  });

  it("shows a refused file by its error code", async () => {
    setFakeApi({ importError: "import_invalid" });
    const { user } = renderApp("/settings?section=data");
    await user.click(await screen.findByRole("button", { name: "Import progress…" }));
    expect(await screen.findByTestId("data-error")).toHaveTextContent("This is not a valid KataBox Arch progress file. Nothing was imported.");
  });

  it("a cancelled dialog does nothing", async () => {
    setFakeApi({ dialogCancelled: true });
    const { user } = renderApp("/settings?section=data");
    await user.click(await screen.findByRole("button", { name: "Export progress…" }));
    await user.click(screen.getByRole("button", { name: "Import progress…" }));
    expect(screen.queryByTestId("data-notice")).toBeNull();
    expect(screen.queryByTestId("import-preview")).toBeNull();
  });

  it("automatic backups: choose a folder, back up now, turn off", async () => {
    const { user } = renderApp("/settings?section=data");
    const backups = await screen.findByTestId("data-backups");
    expect(within(backups).getByTestId("backup-folder")).toHaveTextContent("None (backups are off)");
    expect(within(backups).getByRole("button", { name: "Back up now" })).toBeDisabled();
    await user.click(within(backups).getByRole("button", { name: "Choose folder…" }));
    expect(await within(backups).findByText("D:/Backups/Arch")).toBeInTheDocument();
    await user.click(within(backups).getByRole("button", { name: "Back up now" }));
    expect(await screen.findByTestId("data-notice")).toHaveTextContent("Backed up.");
    expect(within(backups).getByTestId("backup-last")).not.toHaveTextContent("Never");
    await user.click(within(backups).getByRole("button", { name: "Turn off" }));
    expect(await within(backups).findByText("None (backups are off)")).toBeInTheDocument();
    expect(unnamed(backups)).toEqual([]);
  });
});

describe("Settings → About (U3)", () => {
  it("shows version, content, data folder, addresses and shortcuts; notices and diagnostics open", async () => {
    const { user } = renderApp("/settings?section=about");
    const about = await screen.findByTestId("settings-about");
    expect(await within(about).findByTestId("about-version")).toHaveTextContent("0.2.1");
    expect(within(about).getByTestId("about-content")).toHaveTextContent("85 problems, 3 lessons, 37 samples, 20 outage replays");
    expect(within(about).getByTestId("about-data-folder")).toHaveTextContent("C:/Users/me/AppData/Roaming/katabox-arch");
    expect(within(about).getByTestId("about-docs")).toHaveTextContent("docs/user-guide.md");
    expect(within(about).getByTestId("about-changelog")).toHaveTextContent("CHANGELOG.md");
    expect(within(about).getByTestId("about-shortcuts")).toHaveTextContent("Open the command palette");
    expect(within(about).getByRole("button", { name: "Copy: Documentation" })).toBeInTheDocument();

    await user.click(within(about).getByRole("button", { name: "Third-party notices" }));
    expect(await screen.findByTestId("notices-text")).toHaveTextContent("serde: MIT OR Apache-2.0");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByTestId("notices-text")).toBeNull());

    await user.click(within(about).getByRole("button", { name: "Copy diagnostics…" }));
    const diag = await screen.findByTestId("diagnostics-text");
    expect(diag).toHaveTextContent("KataBox Arch 0.2.1");
    expect(diag).toHaveTextContent("UI language: en");
    expect(unnamed(about)).toEqual([]);
  });
});
