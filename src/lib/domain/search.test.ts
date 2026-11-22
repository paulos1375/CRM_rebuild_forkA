import { describe, expect, it } from "vitest";
import { escapeLike, MIN_QUERY_LENGTH, rankMatches, searchTokens } from "./search";

describe("searchTokens", () => {
  it("lowercases, trims and splits on whitespace", () => {
    expect(searchTokens("  Bright  WAVE ")).toEqual(["bright", "wave"]);
  });
  it("returns no tokens for a query shorter than the minimum", () => {
    expect(searchTokens("a")).toEqual([]);
    expect(searchTokens("   ")).toEqual([]);
    expect(MIN_QUERY_LENGTH).toBe(2);
  });
  it("keeps a short word when the whole query is long enough", () => {
    expect(searchTokens("de vries")).toEqual(["de", "vries"]);
  });
  it("caps the number and the length of the words", () => {
    expect(searchTokens("a1 b2 c3 d4 e5 f6 g7")).toHaveLength(5);
    expect(searchTokens("x".repeat(500))[0]).toHaveLength(50);
  });
});

describe("escapeLike", () => {
  it("escapes the characters that mean something in a LIKE pattern", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
  });
  it("leaves plain text alone", () => {
    expect(escapeLike("acme")).toBe("acme");
  });
});

describe("rankMatches", () => {
  const items = [
    { id: 1, name: "Acme Bright" },
    { id: 2, name: "Brightwave Analytics" },
    { id: 3, name: "Zeta Corp" },
    { id: 4, name: "Bright Harbour" },
  ];
  const label = (i: { name: string }) => i.name;

  it("keeps only items that contain every word, in any order", () => {
    expect(rankMatches(items, label, ["bright", "acme"]).map((i) => i.id)).toEqual([1]);
    expect(rankMatches(items, label, ["zzz"])).toEqual([]);
  });
  it("puts names that start with the first word before the rest, then sorts by name", () => {
    expect(rankMatches(items, label, ["bright"]).map((i) => i.id)).toEqual([4, 2, 1]);
  });
  it("ignores case and accents", () => {
    expect(rankMatches([{ name: "Café Noir" }], label, ["cafe"])).toHaveLength(1);
  });
  it("applies the limit after ranking", () => {
    expect(rankMatches(items, label, ["bright"], 2).map((i) => i.id)).toEqual([4, 2]);
  });
  it("returns nothing without words", () => {
    expect(rankMatches(items, label, [])).toEqual([]);
  });
});
