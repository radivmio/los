import type { SiteRepository } from "@/lib/data/sites-repository";
import type { Site } from "@/lib/domain/site";

function cloneSite(site: Site): Site {
  return { ...site };
}

/** In-memory SiteRepository used by service and API route tests. */
export function createInMemorySiteRepository(seed: Site[] = []): SiteRepository {
  const sites = new Map<string, Site>(seed.map((site) => [site.id, cloneSite(site)]));

  return {
    async list() {
      return Array.from(sites.values(), cloneSite);
    },
    async get(id) {
      const site = sites.get(id);
      return site ? cloneSite(site) : null;
    },
    async insert(site) {
      sites.set(site.id, cloneSite(site));
      return cloneSite(site);
    },
    async update(id, update) {
      const current = sites.get(id);
      if (!current) {
        return null;
      }
      const next = update(cloneSite(current));
      sites.set(id, cloneSite(next));
      return cloneSite(next);
    },
    async remove(id) {
      return sites.delete(id);
    },
  };
}
