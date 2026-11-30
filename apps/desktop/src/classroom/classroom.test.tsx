// N6: classroom mode. Students import assignments and save hand-ins; teachers write
// assignments, import hand-ins, and see what each design earns (judged again in Rust).
import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";
import { FAKE_ASSIGNMENT } from "@/test/fakeApi";
import { unnamed } from "@/test/a11y";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeApi();

describe("classroom (N6)", () => {
  it("a student imports an assignment and saves a hand-in", async () => {
    const fake = setFakeApi();
    renderApp("/classroom");
    expect(await screen.findByText("No assignments yet")).toBeInTheDocument();
    expect(screen.getByText(/Nothing is uploaded/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Import assignment…" }));
    const card = await screen.findByTestId("class-assignment");
    expect(within(card).getByRole("heading", { name: "Caching week" })).toBeInTheDocument();
    expect(within(card).getByText("Read the brief twice.")).toBeInTheDocument();
    const items = within(card).getAllByTestId("class-item");
    expect(items[0]).toHaveTextContent("URL Shortener");
    expect(items[0]).toHaveTextContent("Not started");
    // A problem from a pack this student lacks says so in words.
    expect(items[1]).toHaveTextContent("Not installed here");
    // Nothing solved yet: the hand-in waits.
    const save = within(card).getByRole("button", { name: "Save hand-in…" });
    await userEvent.type(within(card).getByLabelText(/Your name/), "Ana");
    expect(save).toBeDisabled();
    expect(fake.api.classSaveHandin).not.toHaveBeenCalled();
    expect(unnamed(document.body)).toEqual([]);
  });

  it("a student with a solved problem hands in", async () => {
    const fake = setFakeApi({ assignments: { student: [FAKE_ASSIGNMENT] } });
    vi.mocked(fake.api.classAssignments).mockImplementation(async (role) =>
      role === "student"
        ? [{ assignment: FAKE_ASSIGNMENT, items: [{ problem_id: FAKE_ASSIGNMENT.problems[0]!, title: "URL Shortener", title_es: "Acortador", status: "solved", best_score: 88 }], added_at: 1, handins: 0 }]
        : [],
    );
    renderApp("/classroom");
    const card = await screen.findByTestId("class-assignment");
    expect(card).toHaveTextContent("1 of 1 solved");
    await userEvent.type(within(card).getByLabelText(/Your name/), "Ana");
    await userEvent.click(within(card).getByRole("button", { name: "Save hand-in…" }));
    expect(fake.api.classSaveHandin).toHaveBeenCalledWith("caching-week-1", "Ana");
    expect(await within(card).findByRole("status")).toHaveTextContent("with 1 solution. Send it to your teacher.");
  });

  it("a teacher writes an assignment, imports hand-ins and reads the table", async () => {
    const fake = setFakeApi();
    renderApp("/classroom");
    await userEvent.click(await screen.findByRole("tab", { name: "Teacher" }));
    const create = screen.getByRole("button", { name: "Create assignment" });
    expect(create).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Title"), "Week 1");
    await userEvent.type(screen.getByLabelText("Find a problem or twist"), "url");
    await userEvent.click(await screen.findByRole("checkbox", { name: "URL Shortener" }));
    expect(screen.getByTestId("class-picked")).toHaveTextContent("URL Shortener");
    await userEvent.click(create);
    expect(fake.api.classCreate).toHaveBeenCalledWith(expect.objectContaining({ title: "Week 1", problems: ["url-shortener"], due: null }));
    const card = await screen.findByTestId("class-assignment");
    expect(within(card).getByText("No hand-ins yet.")).toBeInTheDocument();
    await userEvent.click(within(card).getByRole("button", { name: "Save assignment file…" }));
    expect(await within(card).findByRole("status")).toHaveTextContent("Send it to your class.");
    await userEvent.click(within(card).getByRole("button", { name: "Import hand-ins…" }));
    const imports = await within(card).findByTestId("class-imports");
    expect(imports).toHaveTextContent("ana.kbhandin: Ana, verified.");
    expect(imports).toHaveTextContent("bo.kbhandin: Bo, but a claimed result doesn't match");
    expect(imports).toHaveTextContent("old.kbhandin: not imported");
    const table = await within(card).findByTestId("class-results");
    const ana = within(table).getByRole("row", { name: /Ana/ });
    expect(ana).toHaveTextContent("Verified");
    expect(ana).toHaveTextContent("Accepted · 88");
    expect(within(table).getByRole("row", { name: /Bo/ })).toHaveTextContent("Claims differ");
    expect(unnamed(document.body)).toEqual([]);
  });
});
