// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Site } from "@/lib/domain/site";
import { SitesClient } from "./SitesClient";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

function makeSite(overrides: Partial<Site> = {}): Site {
  return {
    id: "s1",
    title: "YouTube",
    url: "https://youtube.com/",
    description: "Channels",
    visits: 0,
    lastVisitedAt: null,
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

describe("SitesClient", () => {
  it("shows the empty state and summary", () => {
    render(<SitesClient initialSites={[]} />);

    expect(screen.getByRole("heading", { level: 1, name: "Shortcuts" })).toBeInTheDocument();
    expect(screen.getByText("No sites yet")).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    const summary = screen.getByLabelText("Shortcuts summary");
    expect(summary).toHaveTextContent(/0\s*sites/i);
    expect(summary).toHaveTextContent(/0\s*domains/i);
  });

  it("renders sites sorted by title with links, hosts, and notes", () => {
    const youtube = makeSite({ id: "s2", title: "YouTube", url: "https://www.youtube.com/" });
    const github = makeSite({
      id: "s1",
      title: "GitHub",
      url: "https://github.com/",
      description: "",
    });
    render(<SitesClient initialSites={[youtube, github]} />);

    const list = screen.getByRole("list", { name: "Shortcut sites" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("GitHub");
    expect(items[0]).toHaveTextContent("github.com");
    expect(items[0]).not.toHaveTextContent("Channels");
    expect(items[1]).toHaveTextContent("YouTube");
    expect(items[1]).toHaveTextContent("youtube.com");
    expect(items[1]).toHaveTextContent("Channels");

    const link = within(items[1]).getByRole("link");
    expect(link).toHaveAttribute("href", "https://www.youtube.com/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");

    const summary = screen.getByLabelText("Shortcuts summary");
    expect(summary).toHaveTextContent(/2\s*sites/i);
    expect(summary).toHaveTextContent(/2\s*domains/i);
  });

  it("sorts shortcuts by visits and shows visit counts", () => {
    const low = makeSite({ id: "s1", title: "Alpha", visits: 1 });
    const high = makeSite({
      id: "s2",
      title: "Zeta",
      url: "https://zeta.example.com/",
      visits: 9,
      lastVisitedAt: "2026-12-18T09:00:00.000Z",
    });
    const midA = makeSite({
      id: "s3",
      title: "Mid A",
      visits: 4,
      lastVisitedAt: "2026-12-18T09:00:00.000Z",
    });
    const midB = makeSite({
      id: "s4",
      title: "Mid B",
      visits: 4,
      lastVisitedAt: "2026-12-18T10:00:00.000Z",
    });
    render(<SitesClient initialSites={[low, high, midA, midB]} />);

    const list = screen.getByRole("list", { name: "Shortcut sites" });
    const items = within(list).getAllByRole("listitem");
    expect(
      items.map(
        (item) => within(item).getByRole("link").querySelector(".site-card__title")?.textContent,
      ),
    ).toEqual(["Zeta", "Mid B", "Mid A", "Alpha"]);
    expect(items[0]).toHaveTextContent("9 visits");
    expect(items[0]).toHaveTextContent("zeta.example.com");
    expect(items[3]).toHaveTextContent("1 visit");

    const summary = screen.getByLabelText("Shortcuts summary");
    expect(summary).toHaveTextContent(/18\s*visits/i);
  });

  it("records a visit when a shortcut is opened", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ site: makeSite({ id: "s1", title: "YouTube", visits: 3 }) }),
    );
    render(
      <SitesClient initialSites={[makeSite({ id: "s1", title: "YouTube", visits: 2 })]} />,
    );

    fireEvent.click(screen.getByRole("link", { name: /YouTube/ }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/sites/s1/visit");
    expect(init.method).toBe("POST");
    expect(init.keepalive).toBe(true);
  });

  it("filters sites by title, url, or note", async () => {
    const user = userEvent.setup();
    const youtube = makeSite({ id: "s1", title: "YouTube", description: "Channels" });
    const github = makeSite({
      id: "s2",
      title: "GitHub",
      url: "https://github.com/",
      description: "Repos",
    });
    render(<SitesClient initialSites={[youtube, github]} />);

    const search = screen.getByRole("searchbox", { name: "Search sites" });
    await user.type(search, "repos");
    expect(screen.getByText("GitHub")).toBeInTheDocument();
    expect(screen.queryByText("YouTube")).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "youtube.com");
    expect(screen.getByText("YouTube")).toBeInTheDocument();
    expect(screen.queryByText("GitHub")).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "nothing matches");
    expect(screen.getByText("No matches for “nothing matches”")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByText("YouTube")).toBeInTheDocument();
    expect(screen.getByText("GitHub")).toBeInTheDocument();
  });

  it("validates required fields before calling the API", async () => {
    const user = userEvent.setup();
    render(<SitesClient initialSites={[]} />);

    await user.click(screen.getByRole("button", { name: "Add site" }));

    expect(screen.getByText("Title is required.")).toBeInTheDocument();
    expect(screen.getByText("URL is required.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("adds a site, normalizes the url, clears the form, and updates the list", async () => {
    const user = userEvent.setup();
    const created = makeSite({
      id: "s9",
      title: "GitHub",
      url: "https://github.com/",
      description: "Repos",
    });
    fetchMock.mockResolvedValueOnce(Response.json({ site: created }, { status: 201 }));

    render(<SitesClient initialSites={[makeSite({ id: "later", title: "YouTube" })]} />);
    await user.type(screen.getByLabelText("Title"), "GitHub");
    await user.type(screen.getByLabelText("URL"), "github.com");
    await user.type(screen.getByLabelText("Note (optional)"), "Repos");
    await user.click(screen.getByRole("button", { name: "Add site" }));

    expect(await screen.findByText("GitHub added to your shortcuts.")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/sites");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      title: "GitHub",
      url: "https://github.com/",
      description: "Repos",
    });

    expect(screen.getByLabelText("Title")).toHaveValue("");
    expect(screen.getByLabelText("URL")).toHaveValue("");
    expect(screen.getByLabelText("Note (optional)")).toHaveValue("");

    const list = screen.getByRole("list", { name: "Shortcut sites" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("GitHub");
    expect(items[1]).toHaveTextContent("YouTube");
  });

  it("shows server field errors and keeps typed values", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Please fix the highlighted fields.",
            fields: { url: "Enter a valid http or https URL." },
          },
        },
        { status: 400 },
      ),
    );

    render(<SitesClient initialSites={[]} />);
    await user.type(screen.getByLabelText("Title"), "Bad");
    await user.type(screen.getByLabelText("URL"), "ftp://bad");
    await user.click(screen.getByRole("button", { name: "Add site" }));

    expect(await screen.findByText("Enter a valid http or https URL.")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Bad");
    expect(screen.getByText("No sites yet")).toBeInTheDocument();
  });

  it("removes a site and keeps it with an error when removal fails", async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        Response.json(
          { error: { code: "NOT_FOUND", message: "Site not found." } },
          { status: 404 },
        ),
      );

    render(
      <SitesClient
        initialSites={[makeSite({ id: "s1", title: "YouTube" }), makeSite({ id: "s2", title: "GitHub" })]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Remove GitHub" }));
    const confirmDialog = screen.getByRole("alertdialog");
    expect(
      within(confirmDialog).getByRole("heading", { name: "Remove GitHub?" }),
    ).toBeInTheDocument();
    await user.click(within(confirmDialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Remove GitHub" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Yes, remove GitHub",
      }),
    );
    expect(await screen.findByText("GitHub removed from your shortcuts.")).toBeInTheDocument();
    expect(screen.queryByText("GitHub")).not.toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/sites/s2");
    expect(init.method).toBe("DELETE");

    await user.click(screen.getByRole("button", { name: "Remove YouTube" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Yes, remove YouTube",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Site not found.");
    expect(screen.getByText("YouTube")).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("submits with the keyboard via the form", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { site: makeSite({ id: "s9", title: "Docs", url: "https://docs.example.com/" }) },
        { status: 201 },
      ),
    );
    render(<SitesClient initialSites={[]} />);
    await user.type(screen.getByLabelText("Title"), "Docs");
    await user.type(screen.getByLabelText("URL"), "docs.example.com{Enter}");
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText("Docs added to your shortcuts.")).toBeInTheDocument();
  });
});
