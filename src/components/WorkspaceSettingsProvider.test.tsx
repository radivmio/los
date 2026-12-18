// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkspaceSettings } from "@/lib/domain/settings";
import { SettingsClient } from "./SettingsClient";
import { Sidebar } from "./Sidebar";
import { WorkspaceSettingsProvider } from "./WorkspaceSettingsProvider";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/settings",
  useRouter: () => ({ refresh }),
}));

vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const DEFAULT_ORDER: WorkspaceSettings["featureOrder"] = [
  "home",
  "people",
  "tasks",
  "notes",
  "calendar",
];

function initial(overrides: Partial<WorkspaceSettings> = {}): WorkspaceSettings {
  return {
    hiddenFeatures: [],
    featureOrder: DEFAULT_ORDER,
    updatedAt: null,
    ...overrides,
  };
}

function navLabels(): (string | null)[] {
  const nav = screen.getByRole("navigation", { name: "Primary" });
  return within(nav)
    .getAllByRole("link")
    .map((link) => link.textContent?.trim() ?? null);
}

const fetchMock = vi.fn();

beforeEach(() => {
  refresh.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

describe("WorkspaceSettingsProvider", () => {
  it("uses the live context settings over stale sidebar props", () => {
    render(
      <WorkspaceSettingsProvider hiddenFeatures={["calendar"]} featureOrder={DEFAULT_ORDER}>
        <Sidebar hiddenFeatures={[]} featureOrder={DEFAULT_ORDER} />
      </WorkspaceSettingsProvider>,
    );

    expect(screen.queryByRole("link", { name: "Calendar" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tasks" })).toBeInTheDocument();
  });

  it("removes an archived feature from the sidebar as soon as Settings saves", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: ["tasks"],
          featureOrder: DEFAULT_ORDER,
          updatedAt: "2026-12-18T10:00:00.000Z",
        },
      }),
    );

    render(
      <WorkspaceSettingsProvider hiddenFeatures={[]} featureOrder={DEFAULT_ORDER}>
        <Sidebar />
        <SettingsClient initialSettings={initial()} />
      </WorkspaceSettingsProvider>,
    );

    expect(screen.getByRole("link", { name: "Tasks" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Archive Tasks" }));

    expect(
      await screen.findByText(
        "Tasks archived. It is hidden from the sidebar but still reachable by URL.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Tasks" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "People" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Settings" })).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("restores an archived feature into the sidebar as soon as Settings saves", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: [],
          featureOrder: DEFAULT_ORDER,
          updatedAt: "2026-12-18T10:05:00.000Z",
        },
      }),
    );

    render(
      <WorkspaceSettingsProvider hiddenFeatures={["people"]} featureOrder={DEFAULT_ORDER}>
        <Sidebar />
        <SettingsClient initialSettings={initial({ hiddenFeatures: ["people"] })} />
      </WorkspaceSettingsProvider>,
    );

    expect(screen.queryByRole("link", { name: "People" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Restore People" }));

    expect(await screen.findByText("People restored to the sidebar.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "People" })).toHaveAttribute("href", "/people");
  });

  it("reorders the sidebar immediately after a Settings reorder", async () => {
    const reordered: WorkspaceSettings["featureOrder"] = [
      "home",
      "tasks",
      "people",
      "notes",
      "calendar",
    ];
    fetchMock.mockResolvedValueOnce(
      Response.json({
        settings: {
          hiddenFeatures: [],
          featureOrder: reordered,
          updatedAt: "2026-12-18T10:10:00.000Z",
        },
      }),
    );

    render(
      <WorkspaceSettingsProvider hiddenFeatures={[]} featureOrder={DEFAULT_ORDER}>
        <Sidebar />
        <SettingsClient initialSettings={initial()} />
      </WorkspaceSettingsProvider>,
    );

    fireEvent.keyDown(
      screen.getByRole("button", { name: /^Reorder Tasks\./ }),
      { key: "ArrowUp" },
    );

    expect(await screen.findByText("Tasks moved to position 2.")).toBeInTheDocument();
    expect(navLabels()).toEqual([
      "Shortcuts",
      "Tasks",
      "People",
      "Sticky notes",
      "Calendar",
      "Settings",
    ]);
  });
});
