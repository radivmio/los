// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UpdatePanel } from "./UpdatePanel";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

function resultPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    status: "up-to-date",
    currentVersion: "0.1.0",
    latestVersion: "0.1.0",
    releaseUrl: "https://github.com/radivmio/los/releases/tag/v0.1.0",
    publishedAt: "2026-12-18T09:00:00.000Z",
    checkedAt: "2026-12-18T12:00:00.000Z",
    ...overrides,
  };
}

describe("UpdatePanel", () => {
  it("checks GitHub on mount and reports the latest release", async () => {
    fetchMock.mockResolvedValueOnce(Response.json(resultPayload()));

    render(<UpdatePanel />);

    expect(screen.getByText("Checking GitHub for the latest release…")).toBeInTheDocument();
    expect(await screen.findByText("You are on the latest release (v0.1.0).")).toBeInTheDocument();
    expect(screen.getByText("Up to date")).toBeInTheDocument();
    expect(screen.getByText("Last checked 18 Dec 2026, 12:00 UTC")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check for updates" })).toBeEnabled();
    expect(screen.queryByRole("link", { name: "Open release on GitHub" })).not.toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/updates");
    expect(init.cache).toBe("no-store");
  });

  it("explains when the running app is ahead of the latest release", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(resultPayload({ currentVersion: "0.2.0", latestVersion: "0.1.0" })),
    );

    render(<UpdatePanel />);

    expect(
      await screen.findByText(
        "You are running v0.2.0, ahead of the latest published release (v0.1.0).",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Up to date")).toBeInTheDocument();
  });

  it("shows the new version, release notes, and a link when an update is available", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        resultPayload({
          status: "update-available",
          latestVersion: "0.2.0",
          releaseUrl: "https://github.com/radivmio/los/releases/tag/v0.2.0",
          notes: "Top shortcuts on Home.\nFaster dashboard.",
        }),
      ),
    );

    render(<UpdatePanel />);

    expect(
      await screen.findByText((_, node) => node?.textContent === "Version v0.2.0 is available. You are running v0.1.0."),
    ).toBeInTheDocument();
    expect(screen.getByText("Update available")).toBeInTheDocument();
    expect(screen.getByText(/Top shortcuts on Home\./)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Open release on GitHub" });
    expect(link).toHaveAttribute("href", "https://github.com/radivmio/los/releases/tag/v0.2.0");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
  });

  it("reports when no release exists yet", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ status: "no-release", currentVersion: "0.1.0", checkedAt: "2026-12-18T12:00:00.000Z" }),
    );

    render(<UpdatePanel />);

    expect(
      await screen.findByText(
        "You are running v0.1.0. No release has been published on GitHub yet.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("No release yet")).toBeInTheDocument();
  });

  it("shows the error status returned by the update service and allows retrying", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      Response.json({
        status: "error",
        currentVersion: "0.1.0",
        message: "Could not reach GitHub.",
        checkedAt: "2026-12-18T12:00:00.000Z",
      }),
    );
    fetchMock.mockResolvedValueOnce(Response.json(resultPayload()));

    render(<UpdatePanel />);

    expect(
      await screen.findByText(
        "Could not check for updates. Could not reach GitHub. You are running v0.1.0.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Check failed")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Check for updates" }));
    expect(await screen.findByText("You are on the latest release (v0.1.0).")).toBeInTheDocument();
    expect(screen.queryByText("Check failed")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("surfaces a network failure and re-enables the button", async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    fetchMock.mockResolvedValueOnce(Response.json(resultPayload()));

    render(<UpdatePanel />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not reach the local server. Is the app still running?",
    );
    const button = screen.getByRole("button", { name: "Check for updates" });
    expect(button).toBeEnabled();

    await user.click(button);
    expect(await screen.findByText("You are on the latest release (v0.1.0).")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("surfaces an error envelope from the local API", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side." } },
        { status: 500 },
      ),
    );

    render(<UpdatePanel />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong on our side.",
    );
  });

  it("rejects an unexpected response shape", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ status: "mystery" }));

    render(<UpdatePanel />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The update service returned an unexpected response.",
    );
  });
});
