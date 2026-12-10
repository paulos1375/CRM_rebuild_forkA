import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { appearanceOptions } from "./appearance";

// Reads src/app/themes.css and checks that every theme keeps its text readable (spec/05, Appearance).

const css = readFileSync(join(process.cwd(), "src/app/themes.css"), "utf8");

function parseBlocks(): Map<string, Record<string, string>> {
  const themes = new Map<string, Record<string, string>>();
  for (const match of css.matchAll(/\[data-theme="([a-z-]+)"\]\s*\{([^}]*)\}/g)) {
    const props: Record<string, string> = {};
    for (const decl of match[2].matchAll(/(--[a-z-]+):\s*([^;]+);/g)) props[decl[1]] = decl[2].trim();
    if (Object.keys(props).length > 0) themes.set(match[1], { ...themes.get(match[1]), ...props });
  }
  return themes;
}

type Rgb = [number, number, number];

/** oklch(L C H) or oklch(L C H / A) to linear sRGB, clipped. Alpha is ignored: the tests use opaque colours. */
function oklchToLinear(value: string): Rgb {
  const m = value.match(/^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (!m) throw new Error(`Not an oklch colour: ${value}`);
  const L = Number(m[1]);
  const C = Number(m[2]);
  const h = (Number(m[3]) * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clip = (x: number) => Math.min(1, Math.max(0, x));
  return [
    clip(4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s),
    clip(-1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s),
    clip(-0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s),
  ];
}

function luminance(value: string): number {
  const [r, g, b] = oklchToLinear(value);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const themes = parseBlocks();
// Fixed status colours (Tailwind red-700 and amber-700, see src/lib/status-styles.ts).
const overdue = "oklch(0.505 0.213 27.518)";
const noNextAction = "oklch(0.555 0.163 48.4)";

describe("themes.css", () => {
  it("has a block for every theme in the options, and no other", () => {
    expect([...themes.keys()].sort()).toEqual([...appearanceOptions.theme].sort());
  });

  describe.each(appearanceOptions.theme.map((id) => [id]))("%s", (id) => {
    const t = themes.get(id)!;
    // The page is white, or the tint when the page background option is on.
    const pages = [t["--background"], t["--page-tint"]];

    it("keeps body text readable on the page and on cards", () => {
      for (const bg of [...pages, t["--card"]]) {
        expect(contrast(t["--foreground"], bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t["--muted-foreground"], bg)).toBeGreaterThanOrEqual(4.5);
      }
    });

    it("keeps muted text readable on muted surfaces and hover tints", () => {
      expect(contrast(t["--muted-foreground"], t["--muted"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["--accent-foreground"], t["--accent"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["--foreground"], t["--accent"])).toBeGreaterThanOrEqual(4.5);
    });

    it("keeps button text readable", () => {
      expect(contrast(t["--primary-foreground"], t["--primary"])).toBeGreaterThanOrEqual(4.5);
    });

    it("keeps the accent visible as a line, bar or ring (3 to 1 against the page)", () => {
      for (const bg of pages) {
        expect(contrast(t["--brand"], bg)).toBeGreaterThanOrEqual(3);
        expect(contrast(t["--ring"], bg)).toBeGreaterThanOrEqual(3);
      }
    });

    it("keeps the fixed status colours readable on the page", () => {
      for (const bg of pages) {
        expect(contrast(overdue, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(noNextAction, bg)).toBeGreaterThanOrEqual(4.5);
      }
    });
  });

  it("keeps the black header of Mono Contrast readable", () => {
    const block = css.match(/\[data-theme="mono-contrast"\] \.app-header\s*\{([^}]*)\}/)![1];
    const get = (name: string) => block.match(new RegExp(`${name}:\\s*([^;]+);`))![1].trim();
    expect(contrast(get("--foreground"), get("--background"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(get("--muted-foreground"), get("--background"))).toBeGreaterThanOrEqual(4.5);
  });
});
