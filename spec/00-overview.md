# CRM prototype: overview

Status: FROZEN, version 1.0, 2026-11-20. This is the starting spec for the build. From here on, changes are made in the project and logged in `spec/CHANGES.md`.
This spec describes behaviour and rules. It is technology-neutral. Technical choices live in the base `CLAUDE.md`.

## Purpose

A small, HubSpot-inspired CRM for the sales team of an IT firm. It is a test and learning prototype, not a production system. It covers three things: companies, contacts and opportunities. Anything beyond that is listed in `07-deferred-and-open.md`.

## Users

- One persona: the **seller**. Sellers are salespeople and partners (internal founders who shape and close opportunities). Everyone has the same rights and sees the same data.
- Users are a fixed, seeded list. There is no registration, no password and no login screen inside the product.
- A **current user** switcher in the page header selects who is acting. The current user is the default owner of new records and drives the "My opportunities" filter.

## Core principle

Sellers steer the pipeline by **next action**, not by stage. Every list and every board card shows the next action of an opportunity, so gaps are visible at a glance. The tool shows gaps and never blocks work to force a next action.

## In scope for version 1

- Companies, contacts and opportunities, with the relations in `01-data-dictionary.md`
- Stage gates and the rules for closing, reopening and next actions in `02-stages-and-rules.md`
- List and board views, search, filters in `03-views-and-interactions.md`
- Notes and a basic timeline
- Archiving, duplicate warnings, validation in `04-data-handling.md`
- A look and feel in `05-design-brief.md`
- Seed data requirements in `06-seed-requirements.md`

## Next version: processes and staffing

Agreed on 2026-12-08, not yet built. It adds processes that start from the pipeline (the project start after a win, a proposal review, a lost deal follow-up), tasks with an overview and My tasks, and the staffing of won work with employees, skills and role needs. It is described in `08-processes.md`, `09-employee-skills.md` and `10-process-types.md`. A won opportunity creates a project, which holds the delivery period and the staffing, and internal projects can be created by hand; see `11-projects.md`. Tasks are guided by forms and widgets, see `12-guided-tasks.md`. Version 1.0 above stays as frozen.

The AKTA profile, company information from the data service akta.pro (firmographic, business model, company assessment, industry, location and technology, kept in six records per company and shown on the company page, asked for with a button), is described in `13-akta-company-data.md`. It is a draft.

Employee pictures, a round thumbnail per employee and the team of a project shown as a row of them, are described in `14-employee-pictures.md`.

The RFP response, a fourth process type for a formal tender (qualify, ask questions, reply, present) that runs next to the buckets of its opportunity and counts its due dates from the deadlines of the RFP, is described in `processes/process-rfp-response.md`. It is decided and waits for a review before it is built. From now on every process type has its own file in `processes/`, named `process-<type>.md`, and `processes/process-index.md` lists them all.

A catalogue of 28 processes a B2B firm could run in the tool, grouped by the life of a customer with a short and a long description each, is in `15-process-catalogue.md`. Only three of them exist; the rest are ideas, and none of it changes a rule.

## Glossary

| Term | Meaning |
|---|---|
| Company | An organisation the firm sells to or wants to sell to |
| Contact | A person, optionally linked to one company |
| Opportunity | A potential sale to one company. Called "deal" in HubSpot, always "opportunity" here |
| Stage | Where an opportunity is: New, Qualified, Proposal, Negotiation, Won, Lost |
| Stage gate | The fields that must be filled in before an opportunity can enter a stage |
| Next action | The one concrete thing a seller will do next on an opportunity, such as calling a decision maker |
| Needs attention | An open opportunity with no next action, or with an overdue one |
| Proposition | A value proposition the firm offers, such as Software Factory. Chosen from a maintained list |
| Role | How a contact relates to one opportunity, such as decision maker. Set per opportunity-contact link |
| Relationship | Whether a company is a Prospect or a Customer |
| Owner | The one user responsible for a record |
| Open opportunity | An opportunity in New, Qualified, Proposal or Negotiation |
| Process | A defined series of tasks tied to an opportunity, such as the project start after a win. Defined in code, run or cancelled by users. See `08` |
| Project | The work that follows a win, with a delivery period and role needs. External (from a won opportunity) or internal. See `11` |
| Role need | Something a project needs staffed, with required skills and an FTE share, filled by one employee. See `09` and `11` |
| Archive | Hide a record from normal use without deleting it |
