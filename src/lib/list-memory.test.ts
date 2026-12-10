import { describe, expect, it } from "vitest";
import { parseListMemory, queryToRemember, rememberedHref, rememberList, serializeListMemory, type ListMemory } from "./list-memory";

const cookie = (memory: ListMemory) => serializeListMemory(memory);

describe("queryToRemember", () => {
  it("keeps the view and the filters", () => {
    expect(queryToRemember("view=board&owner=all")).toBe("view=board&owner=all");
  });
  it("leaves out the page number", () => {
    expect(queryToRemember("owner=all&page=3")).toBe("owner=all");
    expect(queryToRemember("page=2")).toBe("");
  });
  it("is empty for the defaults", () => {
    expect(queryToRemember("")).toBe("");
  });
});

describe("rememberList", () => {
  it("remembers the view per user and list", () => {
    const memory = rememberList({}, 2, "opportunities", "view=board&owner=all");
    expect(memory).toEqual({ "2": { opportunities: "view=board&owner=all" } });
    expect(rememberList(memory, 5, "opportunities", "stage=won")).toEqual({
      "2": { opportunities: "view=board&owner=all" },
      "5": { opportunities: "stage=won" },
    });
  });
  it("keeps the other lists of the same user", () => {
    const memory = rememberList({ "2": { companies: "owner=all" } }, 2, "projects", "kind=internal");
    expect(memory["2"]).toEqual({ companies: "owner=all", projects: "kind=internal" });
  });
  it("forgets a list when it is shown on its defaults again", () => {
    const memory = rememberList({ "2": { opportunities: "view=board", companies: "owner=all" } }, 2, "opportunities", "");
    expect(memory).toEqual({ "2": { companies: "owner=all" } });
    expect(rememberList(memory, 2, "companies", "")).toEqual({});
  });
  it("does not remember the page number", () => {
    expect(rememberList({}, 2, "opportunities", "view=board&page=4")).toEqual({ "2": { opportunities: "view=board" } });
  });
  it("does not change the memory it was given", () => {
    const before: ListMemory = { "2": { opportunities: "view=board" } };
    rememberList(before, 2, "opportunities", "");
    expect(before).toEqual({ "2": { opportunities: "view=board" } });
  });
  it("ignores a query that is too long", () => {
    const before: ListMemory = { "2": { opportunities: "view=board" } };
    expect(rememberList(before, 2, "opportunities", `q=${"a".repeat(400)}`)).toBe(before);
  });
  it("keeps only percent-encoded text, so odd characters never reach the cookie as they are", () => {
    expect(rememberList({}, 2, "opportunities", "x=<script>")).toEqual({ "2": { opportunities: "x=%3Cscript%3E" } });
  });
  it("stays within the size of a cookie by dropping the users that were used longest ago", () => {
    let memory: ListMemory = {};
    for (let user = 1; user <= 40; user++) {
      for (const list of ["opportunities", "companies", "contacts", "projects", "processes", "tasks"] as const) {
        memory = rememberList(memory, user, list, `owner=all&stage=${"x".repeat(200)}`);
      }
    }
    expect(cookie(memory).length).toBeLessThanOrEqual(3500);
    expect(memory["40"]?.opportunities).toBeDefined();
  });
});

describe("rememberedHref", () => {
  const memory: ListMemory = { "2": { opportunities: "view=board&owner=all" } };
  it("opens the remembered state", () => {
    expect(rememberedHref(memory, 2, "opportunities")).toBe("/opportunities?view=board&owner=all");
  });
  it("opens the plain path when nothing is remembered, for another user, or without a user", () => {
    expect(rememberedHref(memory, 2, "companies")).toBe("/companies");
    expect(rememberedHref(memory, 3, "opportunities")).toBe("/opportunities");
    expect(rememberedHref(memory, null, "opportunities")).toBe("/opportunities");
  });
});

describe("parseListMemory", () => {
  it("reads what serializeListMemory wrote", () => {
    const memory: ListMemory = { "2": { opportunities: "view=board&owner=all" }, "11": { tasks: "user=2" } };
    expect(parseListMemory(cookie(memory))).toEqual(memory);
  });
  it.each([null, undefined, "", "not json", "%E0%A4%A", "[]", "null", '"text"', "123"])("gives nothing for %s", (raw) => {
    expect(parseListMemory(raw as string | null | undefined)).toEqual({});
  });
  it("drops what it does not know: other lists, wrong users, wrong values, odd characters", () => {
    const raw = encodeURIComponent(
      JSON.stringify({
        "2": { opportunities: "view=board", secrets: "a=b", companies: 5, contacts: "<script>", projects: "x".repeat(400), tasks: "" },
        abc: { opportunities: "view=board" },
        "0": { opportunities: "view=board" },
        "3": [],
      }),
    );
    expect(parseListMemory(raw)).toEqual({ "2": { opportunities: "view=board" } });
  });
  it("does not let a list called __proto__ through", () => {
    const raw = encodeURIComponent('{"2":{"__proto__":"a=b","opportunities":"view=board"}}');
    expect(parseListMemory(raw)).toEqual({ "2": { opportunities: "view=board" } });
  });
});
