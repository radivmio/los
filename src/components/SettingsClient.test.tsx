// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkspaceSettings } from "@/lib/domain/settings";
import { SettingsClient } from "./SettingsClient";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const fetchMock = vi.fn();

beforeEach(() => {
  refresh.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

const DEFAULT_ORDER = ["home", "shortcuts", "people", "tasks", "projects", "notes", "calendar"];

function initial(overrides: Partial<WorkspaceSettings> = {}): WorkspaceSettings {
  return {
    hiddenFeatures: [],
    featureOrder: [...DEFAULT_ORDER] as WorkspaceSettings["featureOrder"],
    updatedAt: null,
    ...overrides,
  };
}

function makeDataTransfer() {
  const store = new Map<string, string>();
  return {
    effectAllowed: "",
    dropEffect: "",
    setData: (type: string, value: string) => {
      store.set(type, value);
    },
    getData: (type: string) => store.get(type) ?? "",
  };
}

function rowFor(container: HTMLElement, id: string): HTMLElement {
  const row = container.querySelector<HTMLElement>(`[data-feature-id="${id}"]`);
  if (!row) throw new Error(`Missing row ${id}`);
  return row;
}

const DISPLAY_NAMES: Record<string, string> = {
  home: "Home",
  shortcuts: "Shortcuts",
  people: "People",
  tasks: "Tasks",
  projects: "Projects",
  notes: "Sticky notes",
  calendar: "Calendar",
};

function handleFor(id: string): HTMLElement {
  return screen.getByRole("button", {
    name: new RegExp(`^Reorder ${DISPLAY_NAMES[id]}\\.`),
  });
}

function dragRow(
  container: HTMLElement,
  sourceId: string,
  targetId: string,
  dataTransfer = makeDataTransfer(),
) {
  const handle = handleFor(sourceId);
  fireEvent.dragStart(handle, { dataTransfer });
  fireEvent.dragOver(rowFor(container, targetId), { dataTransfer });
  fireEvent.drop(rowFor(container, targetId), { dataTransfer });
  fireEvent.dragEnd(handle, { dataTransfer });
}

function rowNames(container: HTMLElement): (string | null | undefined)[] {
  return [...container.querySelectorAll(".settings-row h3")].map((node) => node.textContent);
}

describe("SettingsClient", () => {
  it("shows every feature as visible by default", () => {
    render(<SettingsClient initialSettings={initial()} />);

    expect(screen.getByRole("heading", { level: 1, name: "Workspace" })).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Features" });
    expect(list).toHaveTextContent("Home");
    expect(list).toHaveTextContent("Shortcuts");
    expect(list).toHaveTextContent("/shortcuts");
    expect(list).toHaveTextContent("People");
    expect(list).toHaveTextContent("Tasks");
    expect(list).toHaveTextContent("Projects");
    expect(list).toHaveTextContent("/projects");
    expect(list).toHaveTextContent("Sticky notes");
    expect(list).toHaveTextContent("/notes");
    expect(list).toHaveTextContent("Calendar");
    expect(list).toHaveTextContent("/calendar");
    expect(screen.getAllByText("Visible")).toHaveLength(7);
    expect(screen.getByRole("button", { name: "Archive Home" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive Shortcuts" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive People" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive Tasks" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive Projects" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive Sticky notes" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive Calendar" })).toBeInTheDocument();
    expect(screen.queryByText(/Last saved/)).not.toBeInTheDocument();
  });

  it("renders features in their saved order with numbered positions and drag handles", () => {
    const { container } = render(
      <SettingsClient
        initialSettings={initial({
          featureOrder: ["calendar", "tasks", "people", "home", "projects", "notes", "shortcuts"],
        })}
      />,
    );

    expect(rowNames(container)).toEqual([
      "Calendar",
      "Tasks",
      "People",
      "Home",
      "Projects",
      "Sticky notes",
      "Shortcuts",
    ]);
    expect(
      [...container.querySelectorAll(".settings-row__position")].map((node) => node.textContent),
    ).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
    expect(screen.getAllByRole("button", { name: /^Reorder .* Drag/ })).toHaveLength(7);
    const handles = screen.getAllByRole("button", { name: /^Reorder .* Drag/ });
    for (const handle of handles) {
      expect(handle.tagName).toBe("BUTTON");
      expect(handle).toHaveAttribute("type", "button");
    }
    expect(screen.queryByRole("button", { name: /Move .* (up|down)/i })).not.toBeInTheDocument();
  });

  it("archives a feature, sends the updated hidden list, and refreshes the shell", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: ["tasks"],
          featureOrder: DEFAULT_ORDER,
          updatedAt: "2026-12-17T10:00:00.000Z",
        },
      }),
    );

    render(<SettingsClient initialSettings={initial()} />);
    await user.click(screen.getByRole("button", { name: "Archive Tasks" }));

    expect(
      await screen.findByText("Tasks archived. It is hidden from the sidebar but still reachable by URL."),
    ).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/settings");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({
      hiddenFeatures: ["tasks"],
      featureOrder: DEFAULT_ORDER,
    });

    expect(screen.getByRole("button", { name: "Restore Tasks" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive People" })).toBeInTheDocument();
    expect(screen.getByText("Last saved 17 Dec 2026")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("restores an archived feature", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: [],
          featureOrder: DEFAULT_ORDER,
          updatedAt: "2026-12-17T11:00:00.000Z",
        },
      }),
    );

    render(
      <SettingsClient
        initialSettings={initial({
          hiddenFeatures: ["people"],
          updatedAt: "2026-12-17T10:00:00.000Z",
        })}
      />,
    );

    expect(screen.getByRole("button", { name: "Restore People" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Restore People" }));

    expect(
      await screen.findByText("People restored to the sidebar."),
    ).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      hiddenFeatures: [],
      featureOrder: DEFAULT_ORDER,
    });
    expect(screen.getByRole("button", { name: "Archive People" })).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("drags a feature to a new spot and persists the resulting order", async () => {
    const reordered = ["shortcuts", "people", "home", "tasks", "projects", "notes", "calendar"];
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: [],
          featureOrder: reordered,
          updatedAt: "2026-12-17T12:00:00.000Z",
        },
      }),
    );

    const { container } = render(<SettingsClient initialSettings={initial()} />);
    dragRow(container, "home", "people");

    expect(
      await screen.findByText("Home moved to position 3."),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({
      hiddenFeatures: [],
      featureOrder: reordered,
    });
    expect(rowNames(container)).toEqual([
      "Shortcuts",
      "People",
      "Home",
      "Tasks",
      "Projects",
      "Sticky notes",
      "Calendar",
    ]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("drags a feature up the list", async () => {
    const reordered = ["home", "shortcuts", "tasks", "people", "projects", "notes", "calendar"];
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: [],
          featureOrder: reordered,
          updatedAt: "2026-12-17T12:00:00.000Z",
        },
      }),
    );

    const { container } = render(<SettingsClient initialSettings={initial()} />);
    dragRow(container, "tasks", "people");

    expect(await screen.findByText("Tasks moved to position 3.")).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      hiddenFeatures: [],
      featureOrder: reordered,
    });
    expect(rowNames(container)).toEqual([
      "Home",
      "Shortcuts",
      "Tasks",
      "People",
      "Projects",
      "Sticky notes",
      "Calendar",
    ]);
  });

  it("keeps the drag alive when a native drag fires pointercancel", async () => {
    const reordered = ["people", "home", "shortcuts", "tasks", "projects", "notes", "calendar"];
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: [],
          featureOrder: reordered,
          updatedAt: "2026-12-17T12:00:00.000Z",
        },
      }),
    );

    const { container } = render(<SettingsClient initialSettings={initial()} />);
    const dataTransfer = makeDataTransfer();
    const handle = handleFor("people");
    fireEvent.dragStart(handle, { dataTransfer });
    // Chrome fires pointercancel on the source immediately after dragstart.
    fireEvent.pointerCancel(handle, { pointerType: "mouse", pointerId: 1 });
    const homeRow = rowFor(container, "home");
    fireEvent.dragOver(homeRow, { dataTransfer });
    expect(homeRow.className).toContain("settings-row--drop-target");
    fireEvent.drop(homeRow, { dataTransfer });
    fireEvent.dragEnd(handle, { dataTransfer });

    expect(await screen.findByText("People moved to position 1.")).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      hiddenFeatures: [],
      featureOrder: reordered,
    });
    expect(rowNames(container)).toEqual([
      "People",
      "Home",
      "Shortcuts",
      "Tasks",
      "Projects",
      "Sticky notes",
      "Calendar",
    ]);
  });

  it("marks a drop target while dragging over it and clears it on drag end", () => {
    const { container } = render(<SettingsClient initialSettings={initial()} />);
    const dataTransfer = makeDataTransfer();
    const handle = handleFor("home");
    fireEvent.dragStart(handle, { dataTransfer });
    const peopleRow = rowFor(container, "people");
    fireEvent.dragOver(peopleRow, { dataTransfer });

    expect(peopleRow.className).toContain("settings-row--drop-target");
    fireEvent.dragEnd(handle, { dataTransfer });
    expect(peopleRow.className).not.toContain("settings-row--drop-target");
  });

  it("ignores a drop on the same row", () => {
    const { container } = render(<SettingsClient initialSettings={initial()} />);
    dragRow(container, "people", "people");

    expect(fetchMock).not.toHaveBeenCalled();
    expect(rowNames(container)).toEqual([
      "Home",
      "Shortcuts",
      "People",
      "Tasks",
      "Projects",
      "Sticky notes",
      "Calendar",
    ]);
  });

  it("reorders archived features by drag", async () => {
    const reordered = ["home", "shortcuts", "tasks", "people", "projects", "notes", "calendar"];
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: ["people"],
          featureOrder: reordered,
          updatedAt: "2026-12-17T12:00:00.000Z",
        },
      }),
    );

    const { container } = render(
      <SettingsClient initialSettings={initial({ hiddenFeatures: ["people"] })} />,
    );
    dragRow(container, "people", "tasks");

    expect(await screen.findByText("People moved to position 4.")).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      hiddenFeatures: ["people"],
      featureOrder: reordered,
    });
  });

  it("reorders on touch drag using the pointer fallback", async () => {
    const reordered = ["shortcuts", "people", "home", "tasks", "projects", "notes", "calendar"];
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: [],
          featureOrder: reordered,
          updatedAt: "2026-12-17T12:00:00.000Z",
        },
      }),
    );

    const original = document.elementFromPoint;
    const { container } = render(<SettingsClient initialSettings={initial()} />);
    const peopleRow = rowFor(container, "people");
    document.elementFromPoint = vi.fn(() => peopleRow);
    try {
      const handle = handleFor("home");
      fireEvent.pointerDown(handle, { pointerType: "touch", pointerId: 7, clientX: 10, clientY: 10 });
      fireEvent.pointerMove(handle, { pointerType: "touch", pointerId: 7, clientX: 20, clientY: 80 });
      expect(peopleRow.className).toContain("settings-row--drop-target");
      fireEvent.pointerUp(handle, { pointerType: "touch", pointerId: 7, clientX: 20, clientY: 80 });
    } finally {
      document.elementFromPoint = original;
    }

    expect(
      await screen.findByText("Home moved to position 3."),
    ).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      hiddenFeatures: [],
      featureOrder: reordered,
    });
    expect(rowNames(container)).toEqual([
      "Shortcuts",
      "People",
      "Home",
      "Tasks",
      "Projects",
      "Sticky notes",
      "Calendar",
    ]);
  });

  it("reorders with the keyboard from the drag handle", async () => {
    const reordered = ["home", "shortcuts", "tasks", "people", "projects", "notes", "calendar"];
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: [],
          featureOrder: reordered,
          updatedAt: "2026-12-17T12:00:00.000Z",
        },
      }),
    );

    const { container } = render(<SettingsClient initialSettings={initial()} />);
    fireEvent.keyDown(handleFor("tasks"), { key: "ArrowUp" });

    expect(await screen.findByText("Tasks moved to position 3.")).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      hiddenFeatures: [],
      featureOrder: reordered,
    });
    expect(rowNames(container)).toEqual([
      "Home",
      "Shortcuts",
      "Tasks",
      "People",
      "Projects",
      "Sticky notes",
      "Calendar",
    ]);
  });

  it("ignores keyboard moves past the ends of the list", () => {
    render(<SettingsClient initialSettings={initial()} />);

    fireEvent.keyDown(handleFor("home"), { key: "ArrowUp" });
    fireEvent.keyDown(handleFor("calendar"), { key: "ArrowDown" });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the previous state and shows the error when saving fails", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side." } },
        { status: 500 },
      ),
    );

    render(<SettingsClient initialSettings={initial()} />);
    await user.click(screen.getByRole("button", { name: "Archive People" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong on our side.",
    );
    expect(screen.getByRole("button", { name: "Archive People" })).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("disables actions while a save is in flight", async () => {
    const user = userEvent.setup();
    let resolveFetch: (value: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    );

    render(<SettingsClient initialSettings={initial()} />);
    await user.click(screen.getByRole("button", { name: "Archive Tasks" }));

    expect(screen.getByRole("button", { name: "Archive Tasks" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Archive Tasks" })).toHaveTextContent("Archiving…");
    expect(screen.getByRole("button", { name: "Archive People" })).toBeDisabled();
    expect(handleFor("people")).toBeDisabled();

    resolveFetch(
      Response.json({
        settings: {
          hiddenFeatures: ["tasks"],
          featureOrder: DEFAULT_ORDER,
          updatedAt: "2026-12-17T10:00:00.000Z",
        },
      }),
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Restore Tasks" })).toBeEnabled();
    });
  });
});
