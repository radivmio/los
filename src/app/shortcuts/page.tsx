import type { Metadata } from "next";
import { SitesClient } from "@/components/SitesClient";
import { listSites } from "@/lib/services/sites-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shortcuts",
};

export default async function ShortcutsPage() {
  const sites = await listSites();
  return <SitesClient initialSites={sites} />;
}
