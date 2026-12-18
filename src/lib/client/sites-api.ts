import type { Site, SiteDraft } from "../domain/site";
import { request } from "./api-client";

export { ApiError } from "./api-client";

function siteUrl(id: string): string {
  return `/api/sites/${encodeURIComponent(id)}`;
}

export async function createSiteRequest(input: SiteDraft): Promise<Site> {
  const body = await request<{ site: Site }>("/api/sites", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return body.site;
}

export async function recordSiteVisitRequest(id: string): Promise<Site> {
  const body = await request<{ site: Site }>(`${siteUrl(id)}/visit`, {
    method: "POST",
    keepalive: true,
  });
  return body.site;
}

export async function updateSiteRequest(id: string, input: SiteDraft): Promise<Site> {
  const body = await request<{ site: Site }>(siteUrl(id), {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return body.site;
}

export async function deleteSiteRequest(id: string): Promise<void> {
  await request<void>(siteUrl(id), { method: "DELETE" });
}
