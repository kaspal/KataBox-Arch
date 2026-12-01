// N5: the problem editor. Drafts are created, edited, verified and exported through `api`
// (Rust checks and packs them); the page says what is missing in words before Verify.
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { emptyDraft } from "@/test/fakeAuthor";
import { unnamed } from "@/test/a11y";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

describe("problem editor (N5)", () => {
  it("creates a draft from a name and opens it", async () => {
    const fake = setFakeApi();
    renderApp("/author");
    expect(await screen.findByText("No problems yet")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Name"), "Rate limiter");
    expect(screen.getByTestId("author-new-id")).toHaveTextContent("Its id will be rate-limiter.");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(fake.api.authorNew).toHaveBeenCalledWith("rate-limiter");
    expect(await screen.findByRole("heading", { name: "Rate limiter", level: 1 })).toBeInTheDocument();
    // What's missing, in words.
    const todo = await screen.findByTestId("author-missing");
    expect(todo).toHaveTextContent("Give it a Spanish name.");
    expect(todo).toHaveTextContent("Pick the reference design");
    expect(unnamed(document.body)).toEqual([]);
  });

  it("edits, saves, picks designs and verifies", async () => {
    const d = { ...emptyDraft("my-cache"), title: "My cache" };
    const fake = setFakeApi({ drafts: [d] });
    renderApp("/author/my-cache");
    const es = await screen.findByLabelText("Name (Spanish)");
    await userEvent.type(es, "Mi caché");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fake.api.authorSave).toHaveBeenCalledWith(expect.objectContaining({ title_es: "Mi caché" })));
    expect(await screen.findByRole("button", { name: "Saved" })).toBeDisabled();
    // Traffic: shares are shown as a percentage and their total checked.
    await userEvent.click(screen.getByRole("button", { name: "Add a request type" }));
    expect(screen.getByTestId("author-share-total")).toHaveTextContent("Shares add up to 100%");
    expect(screen.getAllByTestId("author-request")).toHaveLength(2);
    // Tests: a new one is a hidden spike.
    await userEvent.click(screen.getByRole("button", { name: "Add a test" }));
    const rows = screen.getAllByTestId("author-test");
    expect(within(rows[1]!).getByLabelText("Hidden")).toBeChecked();
    expect(within(rows[1]!).getByLabelText("Traffic ×")).toHaveValue(3);
    // Designs come from the canvas (empty here, so that button waits) or a saved file (Rust's Open dialog).
    expect(screen.getByRole("button", { name: "Naive design: Use the canvas (0 cards)" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Pick Reference design…" }));
    expect(fake.api.authorImportDesign).toHaveBeenCalledWith("my-cache", false);
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByText("Ready: it checks out like a built-in problem.")).toBeInTheDocument();
    expect(screen.getByTestId("author-verify")).toHaveTextContent("Reference passing on 20 of 20 seeds");
  });

  it("exports picked drafts as a pack", async () => {
    const fake = setFakeApi({ drafts: [{ ...emptyDraft("my-cache"), title: "My cache" }] });
    renderApp("/author");
    await userEvent.click(await screen.findByLabelText("Pick My cache for the pack"));
    expect(screen.getByRole("heading", { name: "Export 1 problem as a pack" })).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Save pack…" });
    expect(save).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Pack name"), "My problems");
    await userEvent.type(screen.getByLabelText("Author"), "Ana");
    await userEvent.click(save);
    expect(fake.api.authorExport).toHaveBeenCalledWith(["my-cache"], expect.objectContaining({ id: "my-problems", name: "My problems", author: "Ana" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Saved C:\\packs\\my-problems.kbpack");
  });
});
