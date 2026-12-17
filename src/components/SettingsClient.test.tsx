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

function initial(overrides: Partial<WorkspaceSettings> = {}): WorkspaceSettings {
  return { hiddenFeatures: [], updatedAt: null, ...overrides };
}

describe("SettingsClient", () => {
  it("shows every feature as visible by default", () => {
    render(<SettingsClient initialSettings={initial()} />);

    expect(screen.getByRole("heading", { level: 1, name: "Workspace" })).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Features" });
    expect(list).toHaveTextContent("Home");
    expect(list).toHaveTextContent("People");
    expect(list).toHaveTextContent("Tasks");
    expect(list).toHaveTextContent("Calendar");
    expect(list).toHaveTextContent("/calendar");
    expect(screen.getAllByText("Visible")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Archive Home" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive People" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive Tasks" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive Calendar" })).toBeInTheDocument();
    expect(screen.queryByText(/Last saved/)).not.toBeInTheDocument();
  });

  it("archives a feature, sends the updated hidden list, and refreshes the shell", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: ["tasks"],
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
    expect(JSON.parse(String(init.body))).toEqual({ hiddenFeatures: ["tasks"] });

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
    expect(JSON.parse(String(init.body))).toEqual({ hiddenFeatures: [] });
    expect(screen.getByRole("button", { name: "Archive People" })).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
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

  it("disables toggles while a save is in flight", async () => {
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

    resolveFetch(
      Response.json({
        settings: { hiddenFeatures: ["tasks"], updatedAt: "2026-12-17T10:00:00.000Z" },
      }),
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Restore Tasks" })).toBeEnabled();
    });
  });
});
