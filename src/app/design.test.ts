import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = readFileSync(fileURLToPath(new URL("./globals.css", import.meta.url)), "utf8");
const layout = readFileSync(fileURLToPath(new URL("./layout.tsx", import.meta.url)), "utf8");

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

  it("collapses nav labels on tablet so six features stay in one row", () => {
    expect(css).toContain(".nav__item-label {\n    display: none;\n  }");
    expect(css).toContain(".nav__item-label {\n    display: inline;\n  }");
  });
});
