// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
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

const DEFAULT_ORDER = ["home", "people", "tasks", "calendar"];

function initial(overrides: Partial<WorkspaceSettings> = {}): WorkspaceSettings {
  return {
    hiddenFeatures: [],
    featureOrder: [...DEFAULT_ORDER] as WorkspaceSettings["featureOrder"],
    updatedAt: null,
    ...overrides,
  };
}

describe("SettingsClient", () => {
  it("shows every feature as visible by default", () => {
    render(<SettingsClient initialSettings={initial()} />);

    expect(screen.getByRole("heading", { level: 1, name: "Workspace" })).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Features" });
    expect(list).toHaveTextContent("Shortcuts");
    expect(list).toHaveTextContent("People");
    expect(list).toHaveTextContent("Tasks");
    expect(list).toHaveTextContent("Calendar");
    expect(list).toHaveTextContent("/calendar");
    expect(screen.getAllByText("Visible")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Archive Shortcuts" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive People" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive Tasks" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive Calendar" })).toBeInTheDocument();
    expect(screen.queryByText(/Last saved/)).not.toBeInTheDocument();
  });

  it("renders features in their saved order with numbered positions", () => {
    render(
      <SettingsClient
        initialSettings={initial({
          featureOrder: ["calendar", "tasks", "people", "home"],
        })}
      />,
    );

    const items = screen.getAllByRole("listitem");
    expect(items.map((item) => item.querySelector("h3")?.textContent)).toEqual([
      "Calendar",
      "Tasks",
      "People",
      "Shortcuts",
    ]);
    expect(items.map((item) => item.querySelector(".settings-row__position")?.textContent)).toEqual(
      ["1", "2", "3", "4"],
    );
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

  it("moves a feature down and persists the new order", async () => {
    const user = userEvent.setup();
    const reordered = ["people", "home", "tasks", "calendar"];
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: [],
          featureOrder: reordered,
          updatedAt: "2026-12-17T12:00:00.000Z",
        },
      }),
    );

    render(<SettingsClient initialSettings={initial()} />);
    await user.click(screen.getByRole("button", { name: "Move Shortcuts down" }));

    expect(
      await screen.findByText("Shortcuts moved down to position 2."),
    ).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({
      hiddenFeatures: [],
      featureOrder: reordered,
    });

    const items = screen.getAllByRole("listitem");
    expect(items.map((item) => item.querySelector("h3")?.textContent)).toEqual([
      "People",
      "Shortcuts",
      "Tasks",
      "Calendar",
    ]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("moves a feature up and persists the new order", async () => {
    const user = userEvent.setup();
    const reordered = ["home", "tasks", "people", "calendar"];
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: [],
          featureOrder: reordered,
          updatedAt: "2026-12-17T12:00:00.000Z",
        },
      }),
    );

    render(<SettingsClient initialSettings={initial()} />);
    await user.click(screen.getByRole("button", { name: "Move Tasks up" }));

    expect(await screen.findByText("Tasks moved up to position 2.")).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      hiddenFeatures: [],
      featureOrder: reordered,
    });
  });

  it("disables out-of-bounds move buttons", () => {
    render(<SettingsClient initialSettings={initial()} />);

    expect(screen.getByRole("button", { name: "Move Shortcuts up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Shortcuts down" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Move Calendar down" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Calendar up" })).toBeEnabled();
  });

  it("reorders archived features too", async () => {
    const user = userEvent.setup();
    const reordered = ["home", "tasks", "people", "calendar"];
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: ["people"],
          featureOrder: reordered,
          updatedAt: "2026-12-17T12:00:00.000Z",
        },
      }),
    );

    render(<SettingsClient initialSettings={initial({ hiddenFeatures: ["people"] })} />);
    await user.click(screen.getByRole("button", { name: "Move People down" }));

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      hiddenFeatures: ["people"],
      featureOrder: reordered,
    });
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
    expect(screen.getByRole("button", { name: "Move People down" })).toBeDisabled();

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
