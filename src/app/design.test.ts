import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = readFileSync(fileURLToPath(new URL("./globals.css", import.meta.url)), "utf8");
const layout = readFileSync(fileURLToPath(new URL("./layout.tsx", import.meta.url)), "utf8");
const settingsPage = readFileSync(
  fileURLToPath(new URL("./settings/page.tsx", import.meta.url)),
  "utf8",
);

function cssToken(name: string): string {
  const match = css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6});`));
  if (!match) {
    throw new Error(`Missing CSS token ${name}`);
  }
  return match[1];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hex
    .slice(1)
    .match(/.{2}/g)!
    .map((channel) => {
      const value = parseInt(channel, 16) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(foreground: string, background: string): number {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background));
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

describe("LifeOS visual identity", () => {
  it("uses the violet index-card palette", () => {
    expect(css).toContain("--bg: #eceaf7;");
    expect(css).toContain("--surface: #fbfaff;");
    expect(css).toContain("--ink: #191333;");
    expect(css).toContain("--accent: #5b3df5;");
    expect(css).toContain("--sidebar: #2b1a78;");
    expect(css).toContain("--marigold: #f5b63f;");
  });

  it("loads the display and body typefaces in the root layout", () => {
    expect(layout).toContain("Bricolage_Grotesque");
    expect(layout).toContain("Instrument_Sans");
    expect(css).toContain("--font-display: var(--font-bricolage)");
    expect(css).toContain("--font-sans: var(--font-instrument-sans)");
  });

  it("uses hard ink shadows and a flat lavender desk background", () => {
    expect(css).toContain("--shadow-hard: 3px 3px 0 var(--ink);");
    expect(css).not.toContain("radial-gradient(1100px 480px at 100% -10%");
  });

  it("keeps the route enter as an opacity-only fade", () => {
    const keyframe = css.match(/@keyframes route-enter \{[\s\S]*?\n\}/)?.[0] ?? "";
    expect(keyframe).toContain("opacity: 0;");
    expect(keyframe).not.toContain("translateY");
  });

  it("respects reduced motion", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("adds a skip link and focusable main landmark", () => {
    expect(layout).toContain('<a className="skip-link" href="#main-content">');
    expect(layout).toContain('<main id="main-content" className="app-main" tabIndex={-1}>');
    expect(css).toContain(".skip-link {\n  position: fixed;");
    expect(css).toMatch(/\.skip-link:focus-visible \{\n  transform: translateY\(0\);/);
  });

  it("hardens touch, headings, and numeric readouts", () => {
    expect(css).toContain("touch-action: manipulation;");
    expect(css).toContain("-webkit-tap-highlight-color:");
    expect(css).toContain("h1,\nh2,\nh3 {\n  text-wrap: balance;\n}");
    expect(css).toContain("font-variant-numeric: tabular-nums;");
  });

  it("styles the confirmation dialog backdrop and modal card", () => {
    expect(css).toContain(".confirm-backdrop {\n  position: fixed;");
    expect(css).toContain("overscroll-behavior: contain;");
    expect(css).toContain(".confirm--modal {\n  width: min(460px, 100%);");
  });

  it("keeps secondary text at 4.5:1 or better on every light surface", () => {
    const surfaces = [
      cssToken("--surface"),
      cssToken("--surface-muted"),
      cssToken("--bg"),
      cssToken("--accent-soft"),
    ];
    for (const ink of ["--ink", "--ink-muted", "--ink-faint"]) {
      for (const surface of surfaces) {
        expect(
          contrastRatio(cssToken(ink), surface),
          `${ink} on ${surface}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("uses the app version in the sidebar footer and drops branch/commit styles", () => {
    expect(css).toMatch(
      /\.sidebar__version \{\n  color: rgba\(244, 241, 255, 0\.66\);\n\}/,
    );
    expect(css).not.toContain(".sidebar__branch");
    expect(layout).toContain("version={APP_VERSION}");
    expect(layout).not.toContain("git-commit");
  });
});

describe("responsive layout", () => {
  it("exports a mobile viewport from the root layout", () => {
    expect(layout).toContain("export const viewport: Viewport");
    expect(layout).toContain('width: "device-width"');
    expect(layout).toContain("initialScale: 1");
  });

  it("uses fluid type and spacing at the base layer", () => {
    expect(css).toContain("font-size: clamp(1rem, 0.95rem + 0.2vw, 1.0625rem);");
    expect(css).toContain("padding: clamp(20px, 3.2vw, 40px) clamp(16px, 3.4vw, 48px)");
  });

  it("covers the standard breakpoints", () => {
    expect(css).toContain("@media (max-width: 1023px)");
    expect(css).toContain("@media (max-width: 767px)");
    expect(css).toContain("@media (max-width: 640px)");
    expect(css).toContain("@media (max-width: 479px)");
    expect(css).toContain("@media (min-width: 1440px)");
  });

  it("wraps the mobile nav and keeps touch targets at 44px", () => {
    expect(css).toContain("grid-template-columns: minmax(0, 1fr);");
    expect(css).toContain("min-height: 44px;");
    expect(css).toContain("@media (pointer: coarse), (max-width: 640px)");
  });

  it("lays out the primary nav as one uniform row of equal-width items", () => {
    expect(css).toContain(
      ".nav__item {\n    flex: 1 1 0;\n    min-width: 0;\n    justify-content: center;",
    );
    expect(css).toContain("flex-wrap: nowrap;");
    expect(css).toContain(
      ".nav__pending {\n  position: absolute;\n  top: 50%;\n  right: 12px;\n  width: 6px;\n  height: 6px;\n  margin-top: -3px;",
    );
  });

  it("hides nav labels on phones while keeping equal-width icon buttons", () => {
    expect(css).toContain(
      "  .nav__item {\n    gap: 0;\n    padding: 8px 4px;\n  }\n\n  .nav__item-label {\n    display: none;\n  }",
    );
  });

  it("keeps Settings out of the sidebar and in the main-column utility bar", () => {
    expect(layout).toContain("<UtilityBar />");
    expect(css).toContain(".utility-bar {\n  display: flex;\n  justify-content: flex-end;");
    expect(css).toContain(".utility-bar__link--active,\n.utility-bar__link--active:hover {\n  background: var(--marigold);");
  });

  it("renders the update panel in Settings with its own status styling", () => {
    expect(settingsPage).toContain("<UpdatePanel />");
    expect(css).toContain(".update-panel {\n  margin-top: 22px;\n}");
    expect(css).toContain(".update-panel__notes {\n  margin-top: 10px;");
    expect(css).toContain(".status-chip--outdated {\n  background: #f7e7b4;");
  });
});

describe("home dashboard", () => {
  it("lays out shortcuts and tasks in two columns that collapse on phones", () => {
    expect(css).toContain(
      ".home-layout {\n  display: grid;\n  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);",
    );
    expect(css).toContain(
      ".home-week__days {\n  display: grid;\n  grid-template-columns: repeat(7, minmax(0, 1fr));",
    );
    expect(css).toContain(
      "@media (max-width: 767px) {\n  .home-layout {\n    grid-template-columns: minmax(0, 1fr);",
    );
    expect(css).toContain(
      ".home-week-day {\n    display: grid;\n    grid-template-columns: 78px minmax(0, 1fr);",
    );
  });

  it("styles shortcut focus, today highlight, and done tasks", () => {
    expect(css).toContain(".home-shortcut__link:focus-visible {");
    expect(css).toContain(".home-week-day--today {");
    expect(css).toMatch(/\.home-task--done \.home-task__title \{[\s\S]*?text-decoration: line-through;/);
    expect(css).toMatch(/\.home-week-entry--done \{[\s\S]*?text-decoration: line-through;/);
  });
});

describe("calendar agenda + sticky note cards", () => {
  it("gives each agenda task its own energy-toned card with section dividers", () => {
    expect(css).toContain(".calendar-agenda__item--low {");
    expect(css).toContain(".calendar-agenda__item--medium {");
    expect(css).toContain(".calendar-agenda__item--high {");
    expect(css).toContain(".calendar-agenda__item--none {");
    expect(css).toContain(".calendar-agenda__section {");
    expect(css).toContain(".calendar-agenda__section--tags,");
    expect(css).toContain(".calendar-agenda__section--action {");
    expect(css).toContain(".calendar-agenda__meta-item {");
  });

  it("crosses out done agenda titles like the calendar grid", () => {
    expect(css).toContain(".calendar-agenda__title--done {");
    expect(css).toMatch(
      /\.calendar-agenda__title--done \{[\s\S]*?text-decoration: line-through;/,
    );
    expect(css).toMatch(/\.calendar-entry--done \{[\s\S]*?text-decoration: line-through;/);
  });

  it("wraps long agenda chip text inside the card instead of overflowing", () => {
    expect(css).toMatch(
      /\.calendar-agenda__chips \{\n  display: inline-flex;\n  flex-wrap: wrap;[\s\S]*?min-width: 0;\n  max-width: 100%;\n\}/,
    );
    expect(css).toMatch(
      /\.calendar-agenda \.role-chip \{\n  display: inline-block;\n  max-width: 100%;[\s\S]*?overflow-wrap: anywhere;/,
    );
  });

  it("lifts sticky notes on hover like the other cards", () => {
    expect(css).toContain(
      ".person-card:hover,\n.person-card:focus-within,\n.sticky-note:hover {\n  box-shadow: var(--shadow-hard-lg);\n  transform: translate(-2px, -2px);\n}",
    );
    expect(css).toContain(
      ".site-card,\n.sticky-note {\n  transition:\n    box-shadow 0.12s ease,\n    transform 0.12s ease;\n}",
    );
  });
});
