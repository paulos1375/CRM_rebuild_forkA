import { describe, expect, it } from "vitest";
import {
  contactName,
  parseContactQuery,
  queryContacts,
  serializeContactQuery,
  type ContactListRow,
  type ContactQuery,
} from "./contact-list";

let nextId = 1;
function row(overrides: Partial<ContactListRow> = {}): ContactListRow {
  const id = nextId++;
  return {
    id,
    first_name: "First",
    last_name: `Last${id}`,
    email: null,
    phone: null,
    company_id: 1,
    company_website: null,
    company_name: "Acme",
    owner_id: 1,
    owner_name: "Sophie de Vries",
    owner_initials: "SV",
    last_activity: null,
    ...overrides,
  };
}

const base: ContactQuery = { owner: null, sort: null, dir: "asc", page: 1 };
const names = (rows: ContactListRow[]) => rows.map(contactName);

describe("parseContactQuery", () => {
  const users = [1, 2];
  it("defaults to every owner, default order, page 1", () => {
    expect(parseContactQuery({}, users)).toEqual(base);
  });
  it("round-trips through serializeContactQuery", () => {
    const q: ContactQuery = { owner: 2, sort: "company", dir: "desc", page: 3 };
    expect(parseContactQuery(Object.fromEntries(serializeContactQuery(q)), users)).toEqual(q);
    expect(parseContactQuery({ owner: "9", sort: "bogus", page: "0" }, users)).toEqual(base);
  });
});

describe("queryContacts", () => {
  it("orders by last name, then first name", () => {
    const rows = [
      row({ first_name: "Zoe", last_name: "Bakker" }),
      row({ first_name: "Anna", last_name: "bakker" }),
      row({ first_name: "Tom", last_name: "Adams" }),
    ];
    expect(names(queryContacts(rows, base).rows)).toEqual(["Tom Adams", "Anna bakker", "Zoe Bakker"]);
  });

  it("filters by owner", () => {
    const rows = [row({ first_name: "A", owner_id: 1 }), row({ first_name: "B", owner_id: 2 })];
    expect(queryContacts(rows, { ...base, owner: 2 }).rows.map((r) => r.first_name)).toEqual(["B"]);
  });

  it("sorts by company and keeps contacts without email or company last", () => {
    const rows = [
      row({ first_name: "NoCo", company_name: null, email: null }),
      row({ first_name: "Z", company_name: "Zeta", email: "z@z.nl" }),
      row({ first_name: "A", company_name: "Acme", email: "a@a.nl" }),
    ];
    expect(queryContacts(rows, { ...base, sort: "company" }).rows.map((r) => r.first_name)).toEqual(["A", "Z", "NoCo"]);
    expect(queryContacts(rows, { ...base, sort: "company", dir: "desc" }).rows.map((r) => r.first_name)).toEqual(["Z", "A", "NoCo"]);
    expect(queryContacts(rows, { ...base, sort: "email", dir: "desc" }).rows.map((r) => r.first_name)).toEqual(["Z", "A", "NoCo"]);
  });

  it("shows 25 rows per page", () => {
    const many = Array.from({ length: 30 }, () => row());
    expect(queryContacts(many, base)).toMatchObject({ total: 30, pageCount: 2 });
    expect(queryContacts(many, { ...base, page: 2 }).rows).toHaveLength(5);
  });
});
