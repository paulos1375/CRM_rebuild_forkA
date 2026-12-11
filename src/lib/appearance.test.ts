import { describe, expect, it } from "vitest";
import { appearanceKeys, defaultAppearance, initScript, parseAppearance, sameAppearance, serializeAppearance, syncAction, validateAppearance } from "./appearance";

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

describe("validateAppearance (the shared setting)", () => {
  it("accepts a complete look with known values", () => {
    const choice = { ...defaultAppearance, theme: "plum", density: "compact" };
    expect(validateAppearance(choice)).toEqual(choice);
    expect(validateAppearance({ ...choice, extra: "ignored" })).toEqual(choice);
  });
  it("refuses a look with a missing, unknown or wrongly typed value, and anything that is not an object", () => {
    const { theme, ...withoutTheme } = defaultAppearance;
    void theme;
    for (const bad of [withoutTheme, { ...defaultAppearance, theme: "neon" }, { ...defaultAppearance, radius: 3 }, null, undefined, "mono", [1], 5]) {
      expect(validateAppearance(bad)).toBeNull();
    }
  });
});

describe("syncAction (a change made here is never lost to an older shared look)", () => {
  it("keeps and saves the look of this browser while a change is waiting to be saved", () => {
    expect(syncAction({ pending: true, seenRev: "a", savedRev: "b" })).toBe("save_local");
    expect(syncAction({ pending: true, seenRev: null, savedRev: "b" })).toBe("save_local");
  });
  it("takes the shared look when this browser has not seen this version, including a browser that never chose", () => {
    expect(syncAction({ pending: false, seenRev: "a", savedRev: "b" })).toBe("take_shared");
    expect(syncAction({ pending: false, seenRev: null, savedRev: "b" })).toBe("take_shared");
  });
  it("does nothing when this browser already has the shared version", () => {
    expect(syncAction({ pending: false, seenRev: "b", savedRev: "b" })).toBe("nothing");
  });
});

describe("sameAppearance", () => {
  it("compares every option", () => {
    expect(sameAppearance(defaultAppearance, { ...defaultAppearance })).toBe(true);
    expect(sameAppearance(defaultAppearance, { ...defaultAppearance, font: "serif" })).toBe(false);
  });
});

describe("initScript", () => {
  it("is valid JavaScript that lists every option key", () => {
    expect(() => new Function(initScript)).not.toThrow();
    for (const key of appearanceKeys) expect(initScript).toContain(`"${key}"`);
  });
});
