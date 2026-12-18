import type { Metadata } from "next";
import { SettingsClient } from "@/components/SettingsClient";
import { UpdatePanel } from "@/components/UpdatePanel";
import { getWorkspaceSettings } from "@/lib/services/settings-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const settings = await getWorkspaceSettings();
  return (
    <SettingsClient initialSettings={settings}>
      <UpdatePanel />
    </SettingsClient>
  );
}
