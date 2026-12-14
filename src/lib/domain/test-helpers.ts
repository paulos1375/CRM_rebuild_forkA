import type { OpportunityFields } from "./types";

/** A valid New opportunity with every optional field empty. */
export function makeOpportunity(overrides: Partial<OpportunityFields> = {}): OpportunityFields {
  return {
    name: "Test opportunity",
    company_id: 1,
    owner_id: 1,
    stage: "new",
    priority: "medium",
    deal_value: null,
    expected_close_date: null,
    project_start_date: null,
    project_end_date: null,
    win_percentage: null,
    propositions: [],
    closing_reason: null,
    closing_note: null,
    closed_date: null,
    rfp: false,
    ...overrides,
  };
}

/** An opportunity with every gate field filled in, in the given stage. */
export function makeFullOpportunity(overrides: Partial<OpportunityFields> = {}): OpportunityFields {
  return makeOpportunity({
    deal_value: 50000,
    expected_close_date: "2027-01-31",
    project_start_date: "2027-03-01",
    project_end_date: "2027-09-01",
    win_percentage: 60,
    propositions: [1],
    ...overrides,
  });
}
