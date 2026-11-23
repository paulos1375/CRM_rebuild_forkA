# Seed data requirements

This file says what the seed data must contain. The seed file itself is written after the specs are frozen and before the build starts, so the data is the same every time it is loaded. Company names and websites are real, well-known companies from the Fortune 500, so that logos can be looked up. Everything else is fictional: the people, their email addresses (on example domains) and phone numbers, the opportunities, deal values, notes and timelines. No real client, person or deal appears in it, and nothing in it describes a real relationship with these companies.

## Volume

| Item | Count |
|---|---|
| Users | 4, with different names, mixing salespeople and founders |
| Companies | about 10, a mix of Prospect and Customer |
| Contacts | about 25, spread over the companies |
| Opportunities | about 20, spread over all six stages |
| Propositions | the four provisional starting values |

## Required edge cases

Every one of these must be present, so the rules can be seen working.

**Next action**
- At least 3 open opportunities with an overdue next action
- At least 3 open opportunities with no next action
- At least 3 open opportunities with a next action due in the future, using different types
- At least 1 opportunity whose timeline shows a completed next action with an outcome note
- At least 1 Won opportunity with a future next action, for example preparing a presentation, and at least 1 closed opportunity with an overdue next action

**Stages and gates**
- At least 1 opportunity in each of the six stages
- At least 2 open opportunities with no deal value yet (in New or Qualified)
- At least 1 opportunity in Negotiation with a win percentage
- At least 1 Won opportunity with a Won reason, and at least 1 Lost opportunity with a Lost reason
- At least 1 opportunity that was reopened, with its history in the timeline
- At least 1 Won and 1 Lost opportunity closed in the current quarter, and 1 closed in an earlier quarter

**People and companies**
- At least 1 opportunity with several contacts who all have the role decision maker
- At least 1 opportunity with contacts in several different roles
- At least 1 contact without a company
- At least 1 contact who moved to another company and still has a role on an opportunity of the former company
- At least 1 company that is a Customer because of a Won opportunity, and at least 1 Customer set by hand with no Won opportunity
- At least 1 company with open opportunities, so the archive restriction can be tried
- At least 1 archived contact that still appears on an opportunity
- At least 1 archived company with closed opportunities
- At least 2 companies with similar names, so the duplicate warning can be tried

**Other fields**
- At least 1 opportunity with several propositions
- All three priorities in use
- Opportunities with different owners, so "My opportunities" differs per user
- At least 1 opportunity with estimated project dates filled in, and at least 1 open one without
