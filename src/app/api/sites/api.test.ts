import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SiteRepository } from "@/lib/data/sites-repository";
import { createInMemorySiteRepository } from "@/test/support/in-memory-site-repository";
import { GET as listSitesRoute, POST as createSiteRoute } from "./route";
import {
  DELETE as deleteSiteRoute,
  GET as getSiteRoute,
  PATCH as updateSiteRoute,
} from "./[id]/route";

const mocks = vi.hoisted(() => ({
  repository: null as SiteRepository | null,
}));

vi.mock("@/lib/data/sites-store", () => ({
  getSiteRepository: () => {
    if (mocks.repository === null) {
      throw new Error("Test repository was not initialised.");
    }
    return mocks.repository;
  },
}));

beforeEach(() => {
  mocks.repository = createInMemorySiteRepository();
});

function jsonRequest(method: string, body?: unknown): Request {
  return new Request("http://localhost/api/sites", {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

function validSite() {
  return {
    title: "YouTube",
    url: "youtube.com",
    description: "Channels",
  };
}

describe("sites API", () => {
  it("lists an empty list", async () => {
    const response = await listSitesRoute();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ sites: [] });
  });

  it("creates a site and returns it in the list", async () => {
    const created = await createSiteRoute(
      jsonRequest("POST", { ...validSite(), title: "  YouTube " }),
    );
    expect(created.status).toBe(201);
    const { site } = await created.json();
    expect(site).toMatchObject({
      title: "YouTube",
      url: "https://youtube.com/",
      description: "Channels",
    });

    const list = await listSitesRoute();
    await expect(list.json()).resolves.toEqual({ sites: [site] });

    const fetched = await getSiteRoute(new Request("http://localhost/api/sites"), context(site.id));
    await expect(fetched.json()).resolves.toEqual({ site });
  });

  it("rejects invalid sites with field errors", async () => {
    const response = await createSiteRoute(
      jsonRequest("POST", { title: "", url: "ftp://x", description: "" }),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields).toMatchObject({
      title: "Title is required.",
      url: "Enter a valid http or https URL.",
    });
  });

  it("updates a site through PATCH", async () => {
    const created = await createSiteRoute(jsonRequest("POST", validSite()));
    const { site } = await created.json();
    const response = await updateSiteRoute(
      jsonRequest("PATCH", { ...validSite(), title: "GitHub", url: "https://github.com" }),
      context(site.id),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      site: { id: site.id, title: "GitHub", url: "https://github.com/" },
    });
  });

  it("deletes a site and returns 404 for missing ones", async () => {
    const created = await createSiteRoute(jsonRequest("POST", validSite()));
    const { site } = await created.json();

    const removed = await deleteSiteRoute(
      new Request("http://localhost/api/sites", { method: "DELETE" }),
      context(site.id),
    );
    expect(removed.status).toBe(204);

    const missing = await deleteSiteRoute(
      new Request("http://localhost/api/sites", { method: "DELETE" }),
      context(site.id),
    );
    expect(missing.status).toBe(404);
    await expect(missing.json()).resolves.toMatchObject({
      error: { code: "NOT_FOUND", message: "Site not found." },
    });
  });

  it("returns 400 for malformed JSON", async () => {
    const response = await createSiteRoute(
      new Request("http://localhost/api/sites", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not json",
      }),
    );
    expect(response.status).toBe(400);
  });
});
