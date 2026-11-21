# Stages and rules

## Stages

The stage list is fixed in version 1, in this order:

**New, Qualified, Proposal, Negotiation, Won, Lost**

New, Qualified, Proposal and Negotiation are the open stages. Won and Lost are closed.

## Stage gates

An opportunity can only enter a stage once its gate fields are filled in. A requirement stays once it has been met.

| Entering | Must be filled in |
|---|---|
| New | Name, company, owner |
| Qualified | Expected close date, at least one proposition |
| Proposal | Deal value, estimated project start date, estimated project end date |
| Negotiation | Win percentage |
| Won | Closing reason from the Won list |
| Lost | Closing reason from the Lost list |

Rules:

- A stage change that lacks gate fields opens a dialog asking for exactly the missing fields. Cancelling leaves the opportunity where it was.
- A move that skips stages must satisfy the gates of every skipped stage as well, so the dialog asks for all missing fields at once.
- Moving to an earlier stage is always allowed and removes no data.
- Moving forward again only asks for what is still missing.
- Reopening a Won or Lost opportunity into an open stage follows the gates of that stage, so a Lost opportunity that never got past New and is reopened into Proposal is asked for the missing fields. A Won opportunity already meets every open gate, so reopening it asks for nothing.
- Priority and next action are optional in every stage.
- Lost is the exception to the skip rule. An opportunity can be lost from any stage, so Lost asks only for its own gate and the gate of New. Won, from an open stage, asks for the gates of every stage up to Negotiation.
- Moving straight from Won to Lost, or from Lost to Won, is a new closing and needs a new closing reason.

## Closing and reopening

- Entering Won or Lost sets the closed date to today.
- A Won or Lost opportunity can be moved back to an open stage by anyone. The earlier closing reason stays in the timeline and a system entry records the reopening. Reopening clears the closed date, the closing reason and the closing note, and the closed date is set again at the next close.
- Closing again requires a new closing reason.

## Relationship promotion

When an opportunity enters Won and its company is a Prospect, the company becomes a Customer and a system entry is added to the company's timeline.

- The system never changes a Customer back to a Prospect.
- Anyone can change a company's relationship by hand at any time, including when creating the company.

## Next action behaviour

- A seller can add, change or remove the next action of an opportunity at any time.
- Completing the next action asks for an optional outcome note. The completed action, with its note, is added to the opportunity's timeline.
- Completing the next action does not require a new one. The opportunity may then have none.
- A next action is **overdue** when its due date is before today.
- Closed opportunities can keep a next action and can be given one, for example to prepare a presentation after a win or to check back after a loss. Entering Won or Lost does not remove it.
- An opportunity **needs attention** when it is open and has no next action, or when it has an overdue next action in any stage. A closed opportunity without a next action is normal and is never flagged.

## Links and history

- A contact can only be linked to an opportunity of its own company at the time the link is made.
- Links are history. The application never removes a link automatically. Only a user can unlink a contact.
- When a contact moves to another company, its links on opportunities of the former company stay, with the role it had. The contact's timeline gets a "company changed" entry.
- When an opportunity is moved to another company, its linked contacts stay linked. The change is logged on the opportunity's timeline.
- Wherever a linked contact now belongs to a different company than the opportunity, the opportunity shows a note such as "now at Acme".

## Ownership

- One owner per record. Anyone can change the owner of any record.
- Owner changes are logged on the record's timeline.
- There are no co-owners or teams.

## Tracked changes

Changes to these opportunity fields add a system entry to the timeline with who and when: stage, owner, deal value, next action.
