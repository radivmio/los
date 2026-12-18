import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import { ArchivedFeatureBanner } from "@/components/ArchivedFeatureBanner";
import { Sidebar } from "@/components/Sidebar";
import { UtilityBar } from "@/components/UtilityBar";
import { WorkspaceSettingsProvider } from "@/components/WorkspaceSettingsProvider";
import { DEFAULT_WORKSPACE_SETTINGS } from "@/lib/domain/settings";
import { normalizeVersion } from "@/lib/domain/version";
import { getWorkspaceSettings } from "@/lib/services/settings-service";
import packageJson from "../../package.json";
import "./globals.css";

const APP_VERSION = normalizeVersion(packageJson.version) ?? packageJson.version;

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
});

const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
});

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2b1a78",
};

export const metadata: Metadata = {
  title: {
    default: "LifeOS",
    template: "%s · LifeOS",
  },
  description: "LifeOS — people, roles, tasks, and how your work gets done.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  let hiddenFeatures = DEFAULT_WORKSPACE_SETTINGS.hiddenFeatures;
  let featureOrder = DEFAULT_WORKSPACE_SETTINGS.featureOrder;
  try {
    const settings = await getWorkspaceSettings();
    hiddenFeatures = settings.hiddenFeatures;
    featureOrder = settings.featureOrder;
  } catch {
    // A settings read failure must not take the whole shell down; fall back
    // to showing every feature and let the Settings page surface the error.
    hiddenFeatures = DEFAULT_WORKSPACE_SETTINGS.hiddenFeatures;
    featureOrder = DEFAULT_WORKSPACE_SETTINGS.featureOrder;
  }

  return (
    <html lang="en" className={`${bricolage.variable} ${instrumentSans.variable}`}>
      <body>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <WorkspaceSettingsProvider
          hiddenFeatures={hiddenFeatures}
          featureOrder={featureOrder}
        >
          <div className="app-shell">
            <Sidebar
              hiddenFeatures={hiddenFeatures}
              featureOrder={featureOrder}
              version={APP_VERSION}
            />
            <main id="main-content" className="app-main" tabIndex={-1}>
              <UtilityBar />
              <ArchivedFeatureBanner hiddenFeatures={hiddenFeatures} />
              {children}
            </main>
          </div>
        </WorkspaceSettingsProvider>
      </body>
    </html>
  );
}
