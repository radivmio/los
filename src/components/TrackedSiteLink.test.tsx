// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Site } from "@/lib/domain/site";
import { TrackedSiteLink } from "./TrackedSiteLink";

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
    visits: 3,
    lastVisitedAt: "2026-12-17T09:00:00.000Z",
    createdAt: "2026-12-17T09:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
    ...overrides,
  };
}

describe("TrackedSiteLink", () => {
  it("renders an external link with forwarded attributes and children", () => {
    render(
      <TrackedSiteLink site={makeSite()} className="shortcut-link" aria-label="Open YouTube">
        <span>YouTube</span>
      </TrackedSiteLink>,
    );

    const link = screen.getByRole("link", { name: "Open YouTube" });
    expect(link).toHaveAttribute("href", "https://youtube.com/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveAttribute("class", "shortcut-link");
    expect(link).toHaveTextContent("YouTube");
  });

  it("records a keepalive visit request when clicked", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ site: makeSite({ visits: 4, lastVisitedAt: "2026-12-18T10:00:00.000Z" }) }),
    );
    const onClick = vi.fn();

    render(
      <TrackedSiteLink site={makeSite({ id: "site/1" })} onClick={onClick}>
        Open
      </TrackedSiteLink>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Open" }));

    expect(onClick).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/sites/site%2F1/visit");
    expect(init.method).toBe("POST");
    expect(init.keepalive).toBe(true);
  });

  it("ignores visit request failures so navigation is never blocked", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const onClick = vi.fn();

    render(
      <TrackedSiteLink site={makeSite()} onClick={onClick}>
        Open
      </TrackedSiteLink>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Open" }));

    expect(onClick).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  it("still records a visit when a custom click handler prevents default", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ site: makeSite({ visits: 4, lastVisitedAt: "2026-12-18T10:00:00.000Z" }) }),
    );

    render(
      <TrackedSiteLink
        site={makeSite()}
        onClick={(event) => {
          event.preventDefault();
        }}
      >
        Open
      </TrackedSiteLink>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Open" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
