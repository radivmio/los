// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "./Sidebar";
import { ArchivedFeatureBanner } from "./ArchivedFeatureBanner";

const navigation = vi.hoisted(() => ({
  pathname: "/",
  pending: false,
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({
    replace: navigation.replace,
    refresh: navigation.refresh,
  }),
}));

vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: navigation.pending }),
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

beforeEach(() => {
  navigation.pathname = "/";
  navigation.pending = false;
});

function navLabels(): (string | undefined)[] {
  const nav = screen.getByRole("navigation", { name: "Primary" });
  return within(nav)
    .getAllByRole("link")
    .map((link) => link.textContent?.trim());
}

describe("Sidebar", () => {
  it("shows Home, People, Tasks, Sticky notes, Calendar, and Settings links by default", () => {
    render(<Sidebar commit="8d8b8ba" />);

    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(navLabels()).toEqual([
      "Home",
      "People",
      "Tasks",
      "Sticky notes",
      "Calendar",
      "Settings",
    ]);
    expect(within(nav).getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    expect(within(nav).getByRole("link", { name: "People" })).toHaveAttribute("href", "/people");
    expect(within(nav).getByRole("link", { name: "Calendar" })).toHaveAttribute(
      "href",
      "/calendar",
    );
    expect(within(nav).getByRole("link", { name: "Home" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "People" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(within(nav).getByRole("link", { name: "Settings" })).toHaveAttribute(
      "href",
      "/settings",
    );
  });

  it("renders features in the saved order and keeps Settings last", () => {
    render(<Sidebar featureOrder={["calendar", "tasks", "people", "home"]} />);

    expect(navLabels()).toEqual([
      "Calendar",
      "Tasks",
      "People",
      "Home",
      "Sticky notes",
      "Settings",
    ]);
  });

  it("appends features missing from a partial saved order", () => {
    render(<Sidebar featureOrder={["tasks", "calendar"]} />);

    expect(navLabels()).toEqual([
      "Tasks",
      "Calendar",
      "Home",
      "People",
      "Sticky notes",
      "Settings",
    ]);
  });

  it("uses a four-tile grid icon for Home", () => {
    render(<Sidebar />);

    const link = screen.getByRole("link", { name: "Home" });
    const icon = link.querySelector("svg");
    expect(icon).not.toBeNull();
    expect(icon?.innerHTML).toContain('<rect x="3.5" y="3.5" width="7" height="7" rx="1.5">');
    expect(icon?.innerHTML).toContain('<rect x="13.5" y="13.5" width="7" height="7" rx="1.5">');
    expect(icon?.innerHTML).not.toContain("M13 2.5 5 13.5h5.8L10.2 21.5 19 10.5h-5.8L13 2.5z");
  });

  it("keeps accessible names on every link when the tablet layout collapses labels", () => {
    render(<Sidebar />);

    const nav = screen.getByRole("navigation", { name: "Primary" });
    for (const label of ["Home", "People", "Tasks", "Sticky notes", "Calendar", "Settings"]) {
      const link = within(nav).getByRole("link", { name: label });
      expect(link).toHaveAttribute("aria-label", label);
      expect(link.querySelector(".nav__item-label")).toHaveTextContent(label);
    }
  });

  it("uses a note-paper icon for Sticky notes", () => {
    render(<Sidebar />);

    const link = screen.getByRole("link", { name: "Sticky notes" });
    expect(link).toHaveAttribute("href", "/notes");
    expect(link.querySelector("svg")?.innerHTML).toContain("M5 3.5h14v10.5l-5 6H5z");
  });

  it("shows only the current commit in the footer", () => {
    render(<Sidebar commit="abc1234" />);

    expect(screen.getByText("abc1234")).toBeInTheDocument();
    expect(screen.queryByText(/Scoring follows/)).not.toBeInTheDocument();
    expect(screen.queryByText(/v0\.1/)).not.toBeInTheDocument();
  });

  it("shows the current branch above the commit in the footer", () => {
    const { container } = render(
      <Sidebar branch="neptune-based-features" commit="abc1234" />,
    );

    const footer = container.querySelector(".sidebar__footer");
    expect(footer).not.toBeNull();
    const lines = [...(footer?.children ?? [])].map((node) => node.textContent);
    expect(lines).toEqual(["neptune-based-features", "abc1234"]);
  });

  it("falls back to unknown branch and commit values", () => {
    const { container } = render(<Sidebar />);

    const footer = container.querySelector(".sidebar__footer");
    const lines = [...(footer?.children ?? [])].map((node) => node.textContent);
    expect(lines).toEqual(["unknown", "unknown"]);
  });

  it("marks links pending while a navigation is in flight", () => {
    navigation.pending = true;
    const { container } = render(<Sidebar />);

    expect(container.querySelectorAll('[data-pending="true"]')).toHaveLength(6);
  });

  it("does not mark links pending once the navigation settles", () => {
    const { container } = render(<Sidebar />);

    expect(container.querySelectorAll('[data-pending="true"]')).toHaveLength(0);
    expect(container.querySelectorAll('[data-pending="false"]')).toHaveLength(6);
  });

  it("filters archived features but always keeps Settings", () => {
    render(<Sidebar hiddenFeatures={["home", "people", "tasks", "notes", "calendar"]} />);

    expect(navLabels()).toEqual(["Settings"]);
  });

  it("filters only the archived feature", () => {
    render(<Sidebar hiddenFeatures={["tasks"]} />);

    expect(screen.getByRole("link", { name: "Home" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "People" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Tasks" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Calendar" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Settings" })).toBeInTheDocument();
  });

  it("keeps archived features in the saved order when restored", () => {
    render(<Sidebar hiddenFeatures={["tasks"]} featureOrder={["calendar", "tasks", "home", "people"]} />);

    expect(navLabels()).toEqual([
      "Calendar",
      "Home",
      "People",
      "Sticky notes",
      "Settings",
    ]);
  });

  it("hides the Calendar link when Calendar is archived", () => {
    render(<Sidebar hiddenFeatures={["calendar"]} />);

    expect(screen.getByRole("link", { name: "Home" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "People" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tasks" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Calendar" })).not.toBeInTheDocument();
  });

  it("marks the matching section active", () => {
    navigation.pathname = "/tasks";
    const { rerender } = render(<Sidebar />);
    expect(screen.getByRole("link", { name: "Tasks" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "People" })).not.toHaveAttribute("aria-current");

    navigation.pathname = "/settings";
    rerender(<Sidebar />);
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    navigation.pathname = "/calendar";
    rerender(<Sidebar />);
    expect(screen.getByRole("link", { name: "Calendar" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Settings" })).not.toHaveAttribute("aria-current");

    navigation.pathname = "/people";
    rerender(<Sidebar />);
    expect(screen.getByRole("link", { name: "People" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");

    navigation.pathname = "/shortcuts";
    rerender(<Sidebar />);
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "People" })).not.toHaveAttribute("aria-current");
  });
});

describe("ArchivedFeatureBanner", () => {
  it("renders nothing when the feature is not archived", () => {
    navigation.pathname = "/tasks";
    const { container } = render(<ArchivedFeatureBanner hiddenFeatures={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing on Settings", () => {
    navigation.pathname = "/settings";
    const { container } = render(<ArchivedFeatureBanner hiddenFeatures={["people", "tasks"]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("announces the archived feature on its route with a link to Settings", () => {
    navigation.pathname = "/people/abc";
    render(<ArchivedFeatureBanner hiddenFeatures={["people"]} />);

    const banner = screen.getByRole("status");
    expect(banner).toHaveTextContent("People is archived.");
    expect(banner).toHaveTextContent("hidden from the sidebar");
    expect(within(banner).getByRole("link", { name: "Manage in Settings" })).toHaveAttribute(
      "href",
      "/settings",
    );
  });

  it("only flags the matching feature", () => {
    navigation.pathname = "/tasks";
    const { container } = render(<ArchivedFeatureBanner hiddenFeatures={["people"]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("Sidebar sign out", () => {
  it("hides the sign-out button when auth is not enabled", () => {
    render(<Sidebar commit="8d8b8ba" />);
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
  });

  it("posts to logout and returns to the login page", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    navigation.replace.mockClear();
    navigation.refresh.mockClear();
    const user = userEvent.setup();
    render(<Sidebar authEnabled />);

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/login"));
    expect(navigation.refresh).toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/logout", { method: "POST" });
    vi.unstubAllGlobals();
  });
});
