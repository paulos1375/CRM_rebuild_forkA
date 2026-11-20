// All interface text lives here, so a translation can be added later.
export const text = {
  appName: "CRM",
  home: {
    title: "CRM prototype",
    intro: "A small CRM for the sales team. Nothing is built here yet.",
  },

  // Labels for the allowed values in spec/01-data-dictionary.md.
  stage: {
    new: "New",
    qualified: "Qualified",
    proposal: "Proposal",
    negotiation: "Negotiation",
    won: "Won",
    lost: "Lost",
  },
  priority: { high: "High", medium: "Medium", low: "Low" },
  relationship: { prospect: "Prospect", customer: "Customer" },
  nextActionType: {
    call_decision_maker: "Call decision maker",
    schedule_meeting: "Schedule meeting",
    send_proposal: "Send proposal",
    follow_up: "Follow up",
    prepare_for_meeting: "Prepare for meeting",
    other: "Other",
  },
  closingReason: {
    price: "Price",
    relationship: "Relationship",
    expertise_or_references: "Expertise or references",
    speed: "Speed",
    solution_fit: "Solution fit",
    competitor: "Competitor",
    no_budget: "No budget",
    stalled_or_no_decision: "Stalled or no decision",
    timing: "Timing",
    not_a_fit: "Not a fit",
    other: "Other",
  },
} as const;
