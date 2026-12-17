import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ArchivedFeatureBanner } from "@/components/ArchivedFeatureBanner";
import { Sidebar } from "@/components/Sidebar";
import { DEFAULT_WORKSPACE_SETTINGS } from "@/lib/domain/settings";
import { getCurrentCommit } from "@/lib/git-commit";
import { getWorkspaceSettings } from "@/lib/services/settings-service";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "LifeOS",
    template: "%s · LifeOS",
  },
  description: "LifeOS — people, roles, tasks, and how your work gets done.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  let hiddenFeatures = DEFAULT_WORKSPACE_SETTINGS.hiddenFeatures;
  try {
    const settings = await getWorkspaceSettings();
    hiddenFeatures = settings.hiddenFeatures;
  } catch {
    // A settings read failure must not take the whole shell down; fall back
    // to showing every feature and let the Settings page surface the error.
    hiddenFeatures = DEFAULT_WORKSPACE_SETTINGS.hiddenFeatures;
  }

  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <div className="app-shell">
          <Sidebar hiddenFeatures={hiddenFeatures} commit={getCurrentCommit()} />
          <main className="app-main">
            <ArchivedFeatureBanner hiddenFeatures={hiddenFeatures} />
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
