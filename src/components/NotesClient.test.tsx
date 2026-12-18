// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StickyNote } from "@/lib/domain/note";
import { NotesClient } from "./NotesClient";

const fetchMock = vi.fn();
const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

beforeEach(() => {
  fetchMock.mockReset();
  refresh.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

function makeNote(overrides: Partial<StickyNote> = {}): StickyNote {
  return {
    id: "n1",
    body: "Call the bank",
    tags: ["admin", "phone"],
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

describe("NotesClient", () => {
  it("shows the empty board state and summary", () => {
    render(<NotesClient initialNotes={[]} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Sticky notes" }),
    ).toBeInTheDocument();
    expect(screen.getByText("No notes yet")).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    const summary = screen.getByLabelText("Notes summary");
    expect(summary).toHaveTextContent(/0\s*notes/i);
    expect(summary).toHaveTextContent(/0\s*tags/i);
  });

  it("renders notes newest first with tags and updated date", () => {
    const older = makeNote({
      id: "n1",
      body: "Older note",
      tags: ["home"],
      createdAt: "2026-12-16T09:00:00.000Z",
      updatedAt: "2026-12-16T09:00:00.000Z",
    });
    const newer = makeNote({
      id: "n2",
      body: "Newer note",
      tags: ["work", "idea"],
      createdAt: "2026-12-18T09:00:00.000Z",
      updatedAt: "2026-12-18T09:00:00.000Z",
    });
    render(<NotesClient initialNotes={[older, newer]} />);

    const list = screen.getByRole("list", { name: "Sticky notes" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Newer note");
    expect(items[0]).toHaveTextContent("#work");
    expect(items[0]).toHaveTextContent("#idea");
    expect(items[0]).toHaveTextContent("Updated 18 Dec 2026");
    expect(items[1]).toHaveTextContent("Older note");
    expect(items[1]).toHaveTextContent("#home");

    const summary = screen.getByLabelText("Notes summary");
    expect(summary).toHaveTextContent(/2\s*notes/i);
    expect(summary).toHaveTextContent(/3\s*tags/i);
  });

  it("filters notes by text or tag and lets the search be cleared", async () => {
    const user = userEvent.setup();
    const bank = makeNote({ id: "n1", body: "Call the bank", tags: ["admin", "phone"] });
    const groceries = makeNote({ id: "n2", body: "Buy groceries", tags: ["errand"] });
    render(<NotesClient initialNotes={[bank, groceries]} />);

    const search = screen.getByRole("searchbox", { name: "Search notes" });
    await user.type(search, "phone");
    expect(screen.getByText("Call the bank")).toBeInTheDocument();
    expect(screen.queryByText("Buy groceries")).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "grocer");
    expect(screen.getByText("Buy groceries")).toBeInTheDocument();
    expect(screen.queryByText("Call the bank")).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "nothing matches");
    expect(screen.getByText("No matches for “nothing matches”")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByText("Call the bank")).toBeInTheDocument();
    expect(screen.getByText("Buy groceries")).toBeInTheDocument();
  });

  it("validates the note and tags before calling the API", async () => {
    const user = userEvent.setup();
    render(<NotesClient initialNotes={[]} />);

    await user.click(screen.getByRole("button", { name: "Add note" }));

    expect(screen.getByText("Note text is required.")).toBeInTheDocument();
    expect(screen.getByText("Add at least one tag.")).toBeInTheDocument();
    expect(screen.getByLabelText("Note")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Tags")).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("adds a note, normalizes tags like tasks, clears the form, and updates the board", async () => {
    const user = userEvent.setup();
    const created = makeNote({
      id: "n9",
      body: "Plan the trip",
      tags: ["deep work", "writing"],
      createdAt: "2026-12-18T10:00:00.000Z",
      updatedAt: "2026-12-18T10:00:00.000Z",
    });
    fetchMock.mockResolvedValueOnce(Response.json({ note: created }, { status: 201 }));

    render(
      <NotesClient
        initialNotes={[makeNote({ id: "older", createdAt: "2026-12-16T09:00:00.000Z" })]}
      />,
    );
    await user.type(screen.getByLabelText("Note"), "Plan the trip");
    await user.type(screen.getByLabelText("Tags"), "Deep Work, #writing, deep work");
    await user.click(screen.getByRole("button", { name: "Add note" }));

    expect(await screen.findByText("Note added to the board.")).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/notes");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      body: "Plan the trip",
      tags: ["deep work", "writing"],
    });

    expect(screen.getByLabelText("Note")).toHaveValue("");
    expect(screen.getByLabelText("Tags")).toHaveValue("");

    const list = screen.getByRole("list", { name: "Sticky notes" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Plan the trip");
    expect(items[0]).toHaveTextContent("#deep work");
    expect(items[0]).toHaveTextContent("#writing");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("shows server field errors and keeps the typed values", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Please fix the highlighted fields.",
            fields: { tags: "Use at most 8 tags." },
          },
        },
        { status: 400 },
      ),
    );

    render(<NotesClient initialNotes={[]} />);
    await user.type(screen.getByLabelText("Note"), "Keep me");
    await user.type(screen.getByLabelText("Tags"), "home");
    await user.click(screen.getByRole("button", { name: "Add note" }));

    expect(await screen.findByText("Use at most 8 tags.")).toBeInTheDocument();
    expect(screen.getByLabelText("Note")).toHaveValue("Keep me");
    expect(screen.getByLabelText("Tags")).toHaveValue("home");
    expect(screen.getByText("No notes yet")).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows a form alert when the API fails without field errors", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side." } },
        { status: 500 },
      ),
    );

    render(<NotesClient initialNotes={[]} />);
    await user.type(screen.getByLabelText("Note"), "Keep me");
    await user.type(screen.getByLabelText("Tags"), "home");
    await user.click(screen.getByRole("button", { name: "Add note" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong on our side.",
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it("edits a note inline and saves the normalized text and tags", async () => {
    const user = userEvent.setup();
    const note = makeNote();
    const updated = makeNote({
      body: "Call the bank before noon",
      tags: ["admin", "money"],
      updatedAt: "2026-12-18T10:00:00.000Z",
    });
    fetchMock.mockResolvedValueOnce(Response.json({ note: updated }));

    render(<NotesClient initialNotes={[note]} />);
    await user.click(screen.getByRole("button", { name: /^Edit note:/ }));

    expect(screen.getByLabelText("Edit note")).toHaveValue("Call the bank");
    expect(screen.getByLabelText("Edit tags")).toHaveValue("admin, phone");
    fireEvent.change(screen.getByLabelText("Edit note"), {
      target: { value: "  Call the bank before noon  " },
    });
    fireEvent.change(screen.getByLabelText("Edit tags"), {
      target: { value: "Admin, #Money, admin" },
    });
    await user.click(screen.getByRole("button", { name: "Save note" }));

    expect(await screen.findByText("Note updated.")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/notes/n1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({
      body: "Call the bank before noon",
      tags: ["admin", "money"],
    });
    expect(screen.queryByLabelText("Edit note")).not.toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Sticky notes" });
    expect(within(list).getByText("Call the bank before noon")).toBeInTheDocument();
    expect(within(list).getByText("#money")).toBeInTheDocument();
    expect(within(list).getByText("Updated 18 Dec 2026")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("validates an edit without calling the API and can be cancelled", async () => {
    const user = userEvent.setup();
    const note = makeNote();
    render(<NotesClient initialNotes={[note]} />);

    await user.click(screen.getByRole("button", { name: /^Edit note:/ }));
    fireEvent.change(screen.getByLabelText("Edit note"), { target: { value: "   " } });
    fireEvent.change(screen.getByLabelText("Edit tags"), { target: { value: "" } });
    await user.click(screen.getByRole("button", { name: "Save note" }));

    expect(screen.getByText("Note text is required.")).toBeInTheDocument();
    expect(screen.getByText("Add at least one tag.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Edit note")).not.toBeInTheDocument();
    expect(screen.getByText("Call the bank")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("keeps the edit open and reports the error when saving fails", async () => {
    const user = userEvent.setup();
    const note = makeNote();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side." } },
        { status: 500 },
      ),
    );

    render(<NotesClient initialNotes={[note]} />);
    await user.click(screen.getByRole("button", { name: /^Edit note:/ }));
    fireEvent.change(screen.getByLabelText("Edit note"), { target: { value: "Changed" } });
    await user.click(screen.getByRole("button", { name: "Save note" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong on our side.",
    );
    expect(screen.getByLabelText("Edit note")).toHaveValue("Changed");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("removes a note from the board", async () => {
    const user = userEvent.setup();
    const note = makeNote();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    render(<NotesClient initialNotes={[note]} />);
    await user.click(screen.getByRole("button", { name: /^Remove note:/ }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Yes, remove note",
      }),
    );

    expect(await screen.findByText("Note removed from the board.")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/notes/n1");
    expect(init.method).toBe("DELETE");
    expect(screen.queryByText("Call the bank")).not.toBeInTheDocument();
    expect(screen.getByText("No notes yet")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("keeps the note and reports the error when removal fails", async () => {
    const user = userEvent.setup();
    const note = makeNote();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: "NOT_FOUND", message: "Note not found." } },
        { status: 404 },
      ),
    );

    render(<NotesClient initialNotes={[note]} />);
    await user.click(screen.getByRole("button", { name: /^Remove note:/ }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Yes, remove note",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Note not found.");
    expect(screen.getByText("Call the bank")).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });
});
