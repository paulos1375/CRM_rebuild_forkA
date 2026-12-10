import { describe, expect, it } from "vitest";
import { appearanceKeys, defaultAppearance, initScript, parseAppearance, serializeAppearance } from "./appearance";

describe("parseAppearance", () => {
  it("gives the default look when there is no cookie", () => {
    expect(parseAppearance(undefined)).toEqual(defaultAppearance);
    expect(parseAppearance("")).toEqual(defaultAppearance);
  });

  it("round-trips a choice", () => {
    const choice = { ...defaultAppearance, theme: "ocean", radius: "round", font: "serif" } as const;
    expect(parseAppearance(serializeAppearance(choice))).toEqual(choice);
  });

  it("ignores damaged and unknown values, keeping the rest", () => {
    expect(parseAppearance("%7Bnot json")).toEqual(defaultAppearance);
    expect(parseAppearance(encodeURIComponent("[1,2]"))).toEqual(defaultAppearance);
    const mixed = encodeURIComponent(JSON.stringify({ theme: "ocean", radius: "triangle", density: 3, extra: "x" }));
    expect(parseAppearance(mixed)).toEqual({ ...defaultAppearance, theme: "ocean" });
  });
});

describe("initScript", () => {
  it("is valid JavaScript that lists every option key", () => {
    expect(() => new Function(initScript)).not.toThrow();
    for (const key of appearanceKeys) expect(initScript).toContain(`"${key}"`);
  });
});
