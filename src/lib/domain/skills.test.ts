import { describe, expect, it } from "vitest";
import {
  isDuplicateItemName,
  isValidLevel,
  qualifies,
  rankEmployees,
  topItems,
  type EmployeeSkills,
  type Item,
  type RequiredItem,
} from "./skills";

const items: Item[] = [
  { id: 1, name: "Architecture", kind: "skill" },
  { id: 2, name: "Testing", kind: "skill" },
  { id: 10, name: "Azure", kind: "technology" },
  { id: 11, name: "AWS", kind: "technology" },
];

const anna: EmployeeSkills = { id: 1, name: "Anna", active: true, pictureKey: null, levels: { 1: 3, 2: 1, 10: 2 } };
const ben: EmployeeSkills = { id: 2, name: "Ben", active: true, pictureKey: null, levels: { 1: 4, 11: 3 } };
const carla: EmployeeSkills = { id: 3, name: "Carla", active: true, pictureKey: null, levels: { 1: 2, 10: 4, 11: 1 } };
const dirk: EmployeeSkills = { id: 4, name: "Dirk", active: false, pictureKey: null, levels: { 1: 4, 10: 4 } };

const need = (...r: [number, number][]): RequiredItem[] => r.map(([itemId, minimum]) => ({ itemId, minimum }));

describe("isValidLevel", () => {
  it("accepts whole numbers from 0 to 4, where 0 means no skill", () => {
    for (const ok of [0, 1, 2, 3, 4]) expect(isValidLevel(ok)).toBe(true);
  });
  it("refuses anything else, because an action can be called with any value", () => {
    for (const bad of [-1, 5, 1.5, NaN, "2", null, undefined, {}, [], true]) expect(isValidLevel(bad)).toBe(false);
  });
});

describe("isDuplicateItemName", () => {
  const existing = [
    { id: 1, name: "Architecture" },
    { id: 10, name: "Azure" },
  ];
  it("compares across both kinds, ignoring case and surrounding spaces", () => {
    expect(isDuplicateItemName("  architecture ", existing)).toBe(true);
    expect(isDuplicateItemName("AZURE", existing)).toBe(true);
    expect(isDuplicateItemName("Testing", existing)).toBe(false);
  });
  it("lets an item keep its own name when it is renamed", () => {
    expect(isDuplicateItemName("Azure", existing, 10)).toBe(false);
    expect(isDuplicateItemName("Azure", existing, 1)).toBe(true);
  });
});

describe("qualifies (spec/09, rule 5)", () => {
  it("needs every required skill at or above its minimum level", () => {
    expect(qualifies(anna, items, need([1, 3], [2, 1]))).toBe(true);
    expect(qualifies(anna, items, need([1, 3], [2, 2]))).toBe(false);
    expect(qualifies(anna, items, need([1, 4]))).toBe(false);
  });
  it("needs at least one required technology at or above its minimum level", () => {
    expect(qualifies(anna, items, need([1, 1], [10, 2], [11, 2]))).toBe(true);
    expect(qualifies(ben, items, need([1, 1], [10, 2], [11, 2]))).toBe(true);
    expect(qualifies(carla, items, need([1, 1], [10, 4], [11, 4]))).toBe(true);
    expect(qualifies(anna, items, need([1, 1], [10, 3], [11, 1]))).toBe(false);
  });
  it("does not need technologies when none are required", () => {
    expect(qualifies(ben, items, need([1, 4]))).toBe(true);
  });
  it("treats a missing level as 0, which never meets a minimum", () => {
    expect(qualifies(ben, items, need([2, 1]))).toBe(false);
  });
  it("does not qualify an employee for a request with no items", () => {
    expect(qualifies(anna, items, [])).toBe(false);
  });
  it("ignores a required item that is not in the list of items", () => {
    expect(qualifies(anna, items, need([1, 1], [999, 1]))).toBe(false);
  });
});

describe("rankEmployees (spec/09, rule 5)", () => {
  const request = need([1, 4], [2, 1]);
  it("offers only active employees who qualify", () => {
    const ranked = rankEmployees([anna, ben, carla, dirk], items, need([1, 1]));
    expect(ranked.map((e) => e.name)).toEqual(["Ben", "Anna", "Carla"]);
  });
  it("orders by the sum of the skill levels plus the highest technology level, then by name", () => {
    const e1: EmployeeSkills = { id: 5, name: "Zed", active: true, pictureKey: null, levels: { 1: 2, 2: 2, 10: 1 } };
    const e2: EmployeeSkills = { id: 6, name: "Amy", active: true, pictureKey: null, levels: { 1: 2, 2: 2, 11: 1 } };
    const e3: EmployeeSkills = { id: 7, name: "Max", active: true, pictureKey: null, levels: { 1: 4, 2: 1, 10: 3, 11: 1 } };
    const ranked = rankEmployees([e1, e2, e3], items, need([1, 1], [2, 1], [10, 1], [11, 1]));
    expect(ranked.map((e) => e.name)).toEqual(["Max", "Amy", "Zed"]);
    expect(ranked[0].score).toBe(4 + 1 + 3);
  });
  it("returns nothing when nobody qualifies", () => {
    expect(rankEmployees([anna, ben], items, request)).toEqual([]);
  });
  it("shows the level of every required item for each offered employee", () => {
    const [first] = rankEmployees([anna], items, need([1, 1], [10, 1], [11, 1]));
    expect(first.levels).toEqual([
      { itemId: 1, level: 3 },
      { itemId: 10, level: 2 },
      { itemId: 11, level: 0 },
    ]);
  });
});

describe("topItems", () => {
  it("lists the highest levels first, ties by name, and cuts at the count", () => {
    expect(topItems(carla, items, 3).map((i) => i.name)).toEqual(["Azure", "Architecture", "AWS"]);
    expect(topItems(anna, items, 2).map((i) => i.name)).toEqual(["Architecture", "Azure"]);
  });
  it("is empty for an employee without skills", () => {
    expect(topItems({ id: 9, name: "New", active: true, pictureKey: null, levels: {} }, items, 3)).toEqual([]);
  });
});
