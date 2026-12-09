# Deferred, provisional and open items

Nothing in this file is part of version 1. It records what was left out on purpose, what is still provisional, and what still needs a decision.

## Deferred on purpose

- Saved views
- Capabilities that group propositions, and a cross-capability label for opportunities that span several
- Weighted pipeline value
- A global list of next actions across all opportunities. Tasks of processes have their own list, My tasks, see `08`
- A related-objects view on companies (service tickets, appointments and similar)
- Richer timelines, attachments, and logging of emails, calls and meetings
- Uploading or replacing a company logo, storing copies of logos, finding a logo from a company name alone, and photos for contacts
- CSV import and export, cloning records, "create and add another"
- Real login, registration, roles and permissions
- Role-based maintenance of the proposition list, for example only an admin role
- External partners as a user type
- Co-owners and teams
- Configurable stages and multiple pipelines
- System-suggested next actions
- Lead status and a lifecycle stage on contacts
- Extra deal fields: deal type, required technologies, project type
- Extra contact fields: primary service interest, technical expertise level, preferred communication channel
- Notifications and emails
- More than one invoice email per company, for example one per contact
- A phone layout
- Languages other than English, and currencies other than the euro

## Provisional lists to refine

These are starting values. Refine them later, for example with AI-assisted research.

- Next-action types
- Contact roles
- Won reasons and Lost reasons
- The proposition list

## Assumptions made while drafting

These filled gaps that were never discussed. All eleven were reviewed one by one on 2026-11-20 and are marked below as confirmed or changed.

1. A contact can only be linked to an opportunity of its own company at the time of linking. Links are history and are never removed automatically. CONFIRMED and refined on 2026-11-20.
2. Archiving a company leaves its contacts and closed opportunities active. CONFIRMED.
3. Notes can be edited or deleted by their author. System entries and completed actions cannot. CONFIRMED.
4. Last activity is the date of the newest timeline entry of any kind. CONFIRMED.
5. Closed opportunities can keep and have a next action. CHANGED: the earlier draft removed it on Won or Lost. Needs attention flags overdue actions in any stage, and a missing action only on open opportunities. CONFIRMED.
6. Company size is a fixed list of five ranges. CONFIRMED.
7. A move that skips stages must satisfy the gates of every skipped stage. CONFIRMED.
8. The proposition settings page is open to every user. CONFIRMED for now. It becomes role-based later.
9. Priority is shown in the opportunity list but not on board cards. CONFIRMED.
10. A contact has one role per opportunity link, and a contact is linked to an opportunity at most once. CONFIRMED.
11. The data dictionary adds system fields (created_at, created_by, updated_at) and a separate next action record, which were not discussed as such. CONFIRMED.

## Open questions

- Which icon belongs to which next-action type, once the type list is refined
