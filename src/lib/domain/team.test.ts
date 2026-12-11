import { describe, expect, it } from "vitest";
import { teamOf, teamStrip, type TeamMember } from "./team";

const person = (id: number, over: Partial<TeamMember> = {}): TeamMember => ({ id, name: `E${id}`, active: true, pictureKey: null, ...over });

describe("teamOf (spec/14 rule 6)", () => {
  it("is the employees picked on the role needs, in the order of the first role need", () => {
    const team = teamOf([{ employee: person(3) }, { employee: person(1) }, { employee: person(2) }]);
    expect(team.map((m) => m.id)).toEqual([3, 1, 2]);
  });
  it("counts an employee once, however many roles they fill", () => {
    const team = teamOf([{ employee: person(1) }, { employee: person(2) }, { employee: person(1) }, { employee: person(1) }]);
    expect(team.map((m) => m.id)).toEqual([1, 2]);
  });
  it("adds nobody for a role need without an employee, and is empty without role needs", () => {
    expect(teamOf([{ employee: null }, { employee: person(5) }, { employee: null }]).map((m) => m.id)).toEqual([5]);
    expect(teamOf([])).toEqual([]);
  });
  it("keeps an inactive employee who is still picked", () => {
    expect(teamOf([{ employee: person(4, { active: false }) }])[0]).toMatchObject({ id: 4, active: false });
  });
});

describe("teamStrip (spec/14 rule 7)", () => {
  const team = Array.from({ length: 11 }, (_, i) => person(i + 1));
  it("shows up to 8 and counts the rest", () => {
    expect(teamStrip(team.slice(0, 8))).toEqual({ shown: team.slice(0, 8), more: 0 });
    const over = teamStrip(team);
    expect(over.shown).toHaveLength(8);
    expect(over.more).toBe(3);
  });
  it("shows a small team in full", () => {
    expect(teamStrip(team.slice(0, 2))).toEqual({ shown: team.slice(0, 2), more: 0 });
    expect(teamStrip([])).toEqual({ shown: [], more: 0 });
  });
});
