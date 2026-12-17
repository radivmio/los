import { SitesClient } from "@/components/SitesClient";
import { listSites } from "@/lib/services/sites-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const sites = await listSites();
  return <SitesClient initialSites={sites} />;
}
