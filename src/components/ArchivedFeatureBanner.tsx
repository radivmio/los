"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { featureForPath, type FeatureId } from "@/lib/domain/settings";
import { useWorkspaceSettings } from "./WorkspaceSettingsProvider";

interface ArchivedFeatureBannerProps {
  hiddenFeatures: FeatureId[];
}

export function ArchivedFeatureBanner({ hiddenFeatures }: ArchivedFeatureBannerProps) {
  const pathname = usePathname();
  const workspaceSettings = useWorkspaceSettings();
  const activeHiddenFeatures = workspaceSettings?.hiddenFeatures ?? hiddenFeatures;
  const feature = featureForPath(pathname);
  if (!feature || !activeHiddenFeatures.includes(feature.id)) {
    return null;
  }

  return (
    <div className="archive-banner" role="status">
      <div className="archive-banner__text">
        <strong>{feature.name} is archived.</strong>
        <span> This feature is hidden from the sidebar, but its data is still here.</span>
      </div>
      <Link href="/settings" className="archive-banner__link">
        Manage in Settings
      </Link>
    </div>
  );
}
