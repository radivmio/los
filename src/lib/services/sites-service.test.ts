import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInMemorySiteRepository } from "../../test/support/in-memory-site-repository";
import type { SiteRepository } from "../data/sites-repository";
import { NotFoundError, ValidationError } from "../domain/errors";
import * as sites from "./sites-service";

let repository: SiteRepository;

beforeEach(() => {
  repository = createInMemorySiteRepository();
});

function siteInput(overrides: Record<string, unknown> = {}) {
  return {
    title: "YouTube",
    url: "youtube.com",
    description: "Channels",
    ...overrides,
  };
}

describe("sites service", () => {
  it("starts empty", async () => {
    await expect(sites.listSites(repository)).resolves.toEqual([]);
  });

  it("creates a site with normalized fields and timestamps", async () => {
    const now = new Date("2026-12-17T09:00:00.000Z");
    const site = await sites.createSite(siteInput(), now, repository);

    expect(site.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(site).toMatchObject({
      title: "YouTube",
      url: "https://youtube.com/",
      description: "Channels",
      visits: 0,
      lastVisitedAt: null,
      createdAt: "2026-12-17T09:00:00.000Z",
      updatedAt: "2026-12-17T09:00:00.000Z",
    });
    await expect(repository.list()).resolves.toEqual([site]);
  });

  it("rejects invalid input without writing", async () => {
    const insertSpy = vi.spyOn(repository, "insert");
    await expect(
      sites.createSite({ title: "", url: "nope" }, new Date(), repository),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(insertSpy).not.toHaveBeenCalled();
    await expect(repository.list()).resolves.toEqual([]);
  });

  it("lists sites sorted alphabetically by title", async () => {
    const base = new Date("2026-12-17T09:00:00.000Z");
    await sites.createSite(siteInput({ title: "YouTube" }), base, repository);
    await sites.createSite(siteInput({ title: "github", url: "github.com" }), base, repository);
    await sites.createSite(siteInput({ title: "Reddit", url: "reddit.com" }), base, repository);

    const listed = await sites.listSites(repository);
    expect(listed.map((site) => site.title)).toEqual(["github", "Reddit", "YouTube"]);
  });

  it("finds and gets sites, throwing NotFound for unknown ids", async () => {
    const created = await sites.createSite(
      siteInput(),
      new Date("2026-12-17T09:00:00.000Z"),
      repository,
    );
    await expect(sites.findSite(created.id, repository)).resolves.toEqual(created);
    await expect(sites.findSite("missing", repository)).resolves.toBeNull();
    await expect(sites.getSite("missing", repository)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("updates a site and preserves createdAt", async () => {
    const created = await sites.createSite(
      siteInput(),
      new Date("2026-12-17T09:00:00.000Z"),
      repository,
    );
    const updated = await sites.updateSite(
      created.id,
      siteInput({ title: "YouTube Music", url: "music.youtube.com", description: "" }),
      new Date("2026-12-18T10:00:00.000Z"),
      repository,
    );
    expect(updated).toMatchObject({
      id: created.id,
      title: "YouTube Music",
      url: "https://music.youtube.com/",
      description: "",
      createdAt: "2026-12-17T09:00:00.000Z",
      updatedAt: "2026-12-18T10:00:00.000Z",
    });
    await expect(
      sites.updateSite("missing", siteInput(), new Date(), repository),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("records visits without changing updatedAt or other fields", async () => {
    const created = await sites.createSite(
      siteInput(),
      new Date("2026-12-17T09:00:00.000Z"),
      repository,
    );

    const first = await sites.recordSiteVisit(
      created.id,
      new Date("2026-12-18T08:00:00.000Z"),
      repository,
    );
    expect(first).toMatchObject({
      id: created.id,
      title: "YouTube",
      visits: 1,
      lastVisitedAt: "2026-12-18T08:00:00.000Z",
      createdAt: "2026-12-17T09:00:00.000Z",
      updatedAt: "2026-12-17T09:00:00.000Z",
    });

    const second = await sites.recordSiteVisit(
      created.id,
      new Date("2026-12-18T09:30:00.000Z"),
      repository,
    );
    expect(second).toMatchObject({
      visits: 2,
      lastVisitedAt: "2026-12-18T09:30:00.000Z",
      updatedAt: "2026-12-17T09:00:00.000Z",
    });
    await expect(repository.get(created.id)).resolves.toEqual(second);
  });

  it("keeps visit history when a site is edited", async () => {
    const created = await sites.createSite(
      siteInput(),
      new Date("2026-12-17T09:00:00.000Z"),
      repository,
    );
    await sites.recordSiteVisit(
      created.id,
      new Date("2026-12-18T08:00:00.000Z"),
      repository,
    );

    const updated = await sites.updateSite(
      created.id,
      siteInput({ title: "YouTube Music" }),
      new Date("2026-12-18T10:00:00.000Z"),
      repository,
    );
    expect(updated).toMatchObject({
      title: "YouTube Music",
      visits: 1,
      lastVisitedAt: "2026-12-18T08:00:00.000Z",
      updatedAt: "2026-12-18T10:00:00.000Z",
    });
  });

  it("throws NotFound when recording a visit to a missing site", async () => {
    await expect(
      sites.recordSiteVisit("missing", new Date("2026-12-18T08:00:00.000Z"), repository),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("deletes a site and reports missing ones", async () => {
    const created = await sites.createSite(
      siteInput(),
      new Date("2026-12-17T09:00:00.000Z"),
      repository,
    );
    await sites.deleteSite(created.id, repository);
    await expect(repository.list()).resolves.toEqual([]);
    await expect(sites.deleteSite(created.id, repository)).rejects.toBeInstanceOf(NotFoundError);
  });
});
