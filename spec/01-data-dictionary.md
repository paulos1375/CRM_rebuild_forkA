# Data dictionary

The single source for entities, fields, relations and allowed values. Use these names exactly, so that seed data, screens, code and tests all agree.

Conventions:

- **Key** is a logical name in snake_case. It is not a database column. Each build maps it to its own code.
- **Label** is what the user sees in the interface.
- **Required** is Always, No, or From followed by a stage. `02-stages-and-rules.md` is the authority for stage gates. If this column and that file ever differ, that file wins.
- Lists marked **provisional** hold starting values to be refined later.
- **System** fields are set by the application and never typed by a user.

## Relations

| Relation | Cardinality | Rules |
|---|---|---|
| company to contact | one company has 0..n contacts. A contact has 0..1 company | |
| company to opportunity | one company has 0..n opportunities. An opportunity has exactly 1 company | |
| opportunity to contact | many to many, through an opportunity contact link | A contact can only be linked to an opportunity of its own company at the time the link is made. The pair exists at most once. Links are history and are never removed automatically |
| opportunity to proposition | many to many | At least one from Qualified |
| opportunity to next action | 0..1 open next action | Completed and removed ones live on in the timeline |
| any record to owner | exactly 1 user | Companies, contacts and opportunities |
| note to record | exactly 1 company, contact or opportunity | |
| timeline entry to record | exactly 1 company, contact or opportunity | |
| opportunity to process | one opportunity has 0..n processes, at most one running per type | Fields of Process, Task, Employee, Role need and the process types are in `08` and `10` |
| opportunity to project | one opportunity has 0..1 project, created by the win | Fields of Project are in `11`. A project can also exist without an opportunity |
| project to role need | one project has 0..n role needs, each filled by 0..1 employee | See `11` |
| company to project | one company has 0..n external projects, through its opportunities | Internal projects have no company |
| employee to item | many to many, through an employee level of 1 to 4 | Items are skills or technologies, see `09` |
| company to Akta records | one company has 0..1 of each of six Akta records: firmographic, business model, company assessment, industry, location and technology | Fetched from akta.pro in one request, so a company has all six or none. Every request is also logged in an Akta request record. Fields are in `13` |

## Company

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| name | Name | text | Always | | 1 to 200 characters, trimmed |
| website | Website | text | No | | Stored as typed |
| industry | Industry | choice | No | | The Industry list, see `13`. Before this change it was free text |
| size | Size | choice | No | | company_size |
| country | Country | text | No | | |
| city | City | text | No | | |
| invoice_email | Invoice email | email | No | | Filled in by the invoicing task of a project start, see `12` |
| customer_reference | Customer reference | text | No | | At most 200 characters, see `12` |
| payment_term_days | Payment term (days) | number | No | | A whole number from 0 to 365, see `12` |
| relationship | Relationship | choice | Always | prospect | company_relationship |
| owner | Owner | user | Always | current user | |
| archived | Archived | yes/no | Always | no | |
| created_at, created_by, updated_at | | System | | | |

## Contact

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| first_name | First name | text | Always | | 1 to 200 characters, trimmed |
| last_name | Last name | text | Always | | 1 to 200 characters, trimmed |
| email | Email | text | No | | Must look like an email address when filled in |
| phone | Phone | text | No | | Free text, no format check |
| job_title | Job title | text | No | | |
| company | Company | company | No | | |
| owner | Owner | user | Always | current user | |
| archived | Archived | yes/no | Always | no | |
| created_at, created_by, updated_at | | System | | | |

## Opportunity

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| name | Name | text | Always | | 1 to 200 characters, trimmed |
| company | Company | company | Always | | |
| owner | Owner | user | Always | current user | |
| stage | Stage | choice | Always | new | stage |
| priority | Priority | choice | Always | medium | priority |
| deal_value | Deal value | amount | From Proposal | | Euros, 0 or more, whole euros are enough |
| expected_close_date | Expected close date | date | From Qualified | | Any date. A past date shows a small warning |
| project_start_date | Estimated project start date | date | From Proposal | | The estimate that the project takes its delivery period from at the win, see `11` |
| project_end_date | Estimated project end date | date | From Proposal | | Not before project_start_date |
| win_percentage | Win percentage | whole number | From Negotiation | | 0 to 100 |
| propositions | Propositions | several of proposition | From Qualified | | At least one |
| closing_reason | Closing reason | choice | From Won, From Lost | | won_reason when the stage is won, lost_reason when it is lost |
| closing_note | Closing note | text | No | | Required when closing_reason is other. At most 5,000 characters |
| closed_date | Closed date | date | System | | Set when the stage becomes won or lost. Cleared when the opportunity is reopened |
| rfp | RFP | yes/no | Always | no | A formal RFP. Ticking it starts an RFP response, see `processes/process-rfp-response.md`. Locked while that process runs |
| archived | Archived | yes/no | Always | no | |
| created_at, created_by, updated_at | | System | | | |

## Next action

At most one open next action per opportunity.

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| opportunity | Opportunity | opportunity | Always | | |
| type | Type | choice | Always | | next_action_type |
| due_date | Due date | date | Always | | |
| note | Note | text | No | | Required when type is other. At most 5,000 characters |

Completing it asks for an optional outcome note of at most 5,000 characters. The completed action and that note become a timeline entry.

## Opportunity contact link

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| opportunity | Opportunity | opportunity | Always | | |
| contact | Contact | contact | Always | | Must belong to the opportunity's company |
| role | Role | choice | Always | | contact_role. One role per link |

## Note

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| record | Record | company, contact or opportunity | Always | | |
| text | Text | text | Always | | Plain text, at most 5,000 characters |
| author | Author | user | System | current user | |
| created_at, updated_at | | System | | | |

## Timeline entry

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| record | Record | company, contact or opportunity | Always | | |
| entry_type | Type | choice | System | | timeline_entry_type |
| detail | Detail | text | System | | What changed, or the note or outcome text. At most 11,000 characters: the system's own wording plus up to two texts of at most 5,000 characters, for example the note of a next action and its outcome note |
| actor | Done by | user | System | | |
| created_at | When | System | | | |

## User

A fixed, seeded list.

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| name | Name | text | Always | | |
| initials | Initials | text | Always | | 2 characters |

## Proposition

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| name | Name | text | Always | | 1 to 200 characters, trimmed. Unique among all propositions, active or not, ignoring case |
| active | Active | yes/no | Always | yes | A deactivated proposition cannot be chosen again and stays on opportunities that already use it |

## Derived values

Calculated when needed, never typed in.

| Key | Applies to | Definition |
|---|---|---|
| is_open | opportunity | stage is new, qualified, proposal or negotiation |
| is_overdue | opportunity | a next action exists and its due date is before today |
| needs_attention | opportunity | is_overdue is true, or is_open is true and the opportunity has no next action |
| last_activity | company, contact, opportunity | created_at of the newest timeline entry on the record |
| open_opportunity_count | company | number of non-archived opportunities of the company with is_open true |
| logo_domain | company | the host name of the website, in lowercase, without "www.", scheme, path, port or login details. Empty when the website is empty or has no usable host. Used to look up the logo, see `04-data-handling.md` |

## Enumerations

### stage
| Key | Label | Open |
|---|---|---|
| new | New | yes |
| qualified | Qualified | yes |
| proposal | Proposal | yes |
| negotiation | Negotiation | yes |
| won | Won | no |
| lost | Lost | no |

### priority
high (High), medium (Medium), low (Low)

### company_relationship
prospect (Prospect), customer (Customer)

### company_size
1_10 (1-10), 11_50 (11-50), 51_200 (51-200), 201_1000 (201-1000), 1000_plus (1000+)

### next_action_type (provisional)
call_decision_maker (Call decision maker), schedule_meeting (Schedule meeting), send_proposal (Send proposal), follow_up (Follow up), prepare_for_meeting (Prepare for meeting), other (Other)

### contact_role (provisional)
decision_maker (Decision maker), influencer (Influencer), champion (Champion), budget_holder (Budget holder), user (User), other (Other)

### won_reason (provisional)
price (Price), relationship (Relationship), expertise_or_references (Expertise or references), speed (Speed), solution_fit (Solution fit), other (Other)

### lost_reason (provisional)
price (Price), competitor (Competitor), no_budget (No budget), stalled_or_no_decision (Stalled or no decision), timing (Timing), not_a_fit (Not a fit), other (Other)

### proposition starting values (provisional, maintained in settings)
software_factory (Software Factory), craft_database (Craft Database), first_digital_project (First Digital Project), digital_transformation (Digital Transformation)

### timeline_entry_type
note, next_action_completed, next_action_removed, created, stage_changed, owner_changed, deal_value_changed, next_action_changed, reopened, relationship_promoted, company_changed, archived, restored

Process entries, from `08`: delivery_dates_set, staffing_changed, process_started, process_stage_completed, process_completed, process_cancelled, process_escalated, task_added, task_done, task_skipped, task_reassigned, task_due_date_changed, process_owner_changed

AKTA profile, from `13`: akta_profile

### process_type, process_status, process_stage
process_type: project_start, proposal_review, lost_deal_followup, rfp_response. process_status: running, completed, cancelled. process_stage: project start has kickoff, scheduling, start; proposal review has prepare, review, send; lost deal follow-up has debrief, stay_in_touch; RFP response has qualify, questions, reply, present. A task of a template has a yes or no mark independent_review. See `08` and `10`.

### skill level and item kind
Levels 1 Novice, 2 Intermediate, 3 Advanced, 4 Expert; 0 is not stored. Item kind: skill or technology. Starting items are in `09`.
