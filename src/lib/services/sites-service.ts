import { randomUUID } from "node:crypto";
import type { SiteRepository } from "../data/sites-repository";
import { getSiteRepository } from "../data/sites-store";
import { NotFoundError } from "../domain/errors";
import { compareSitesByTitle, parseSiteDraft, type Site } from "../domain/site";

export async function listSites(
  repository: SiteRepository = getSiteRepository(),
): Promise<Site[]> {
  const sites = await repository.list();
  return [...sites].sort(compareSitesByTitle);
}

export async function findSite(
  id: string,
  repository: SiteRepository = getSiteRepository(),
): Promise<Site | null> {
  return repository.get(id);
}

export async function getSite(
  id: string,
  repository: SiteRepository = getSiteRepository(),
): Promise<Site> {
  const site = await repository.get(id);
  if (!site) {
    throw new NotFoundError("Site not found.");
  }
  return site;
}

export async function createSite(
  input: unknown,
  now: Date = new Date(),
  repository: SiteRepository = getSiteRepository(),
): Promise<Site> {
  const draft = parseSiteDraft(input);
  const timestamp = now.toISOString();
  const site: Site = {
    id: randomUUID(),
    title: draft.title,
    url: draft.url,
    description: draft.description,
    visits: 0,
    lastVisitedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  return repository.insert(site);
}

export async function updateSite(
  id: string,
  input: unknown,
  now: Date = new Date(),
  repository: SiteRepository = getSiteRepository(),
): Promise<Site> {
  const draft = parseSiteDraft(input);
  const updated = await repository.update(id, (site) => ({
    ...site,
    title: draft.title,
    url: draft.url,
    description: draft.description,
    updatedAt: now.toISOString(),
  }));
  if (!updated) {
    throw new NotFoundError("Site not found.");
  }
  return updated;
}

export async function recordSiteVisit(
  id: string,
  now: Date = new Date(),
  repository: SiteRepository = getSiteRepository(),
): Promise<Site> {
  const visitedAt = now.toISOString();
  const updated = await repository.update(id, (site) => ({
    ...site,
    visits: site.visits + 1,
    lastVisitedAt: visitedAt,
  }));
  if (!updated) {
    throw new NotFoundError("Site not found.");
  }
  return updated;
}

export async function deleteSite(
  id: string,
  repository: SiteRepository = getSiteRepository(),
): Promise<void> {
  const removed = await repository.remove(id);
  if (!removed) {
    throw new NotFoundError("Site not found.");
  }
}
