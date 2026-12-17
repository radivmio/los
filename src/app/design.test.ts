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
