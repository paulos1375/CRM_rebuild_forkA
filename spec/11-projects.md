# Projects: the work after a win, and the staffing of it

Status: AGREED, 2026-12-09, with all assumptions reviewed. Not part of version 1.0 and not yet built. It changes where staffing lives in `08-processes.md` and `09-employee-skills.md`: role needs belong to a **project**, not to an opportunity.
Like the rest of the spec, this describes behaviour only.

## Purpose

An opportunity is a deal. A **project** is the work that follows: it has a delivery period and people on it. Winning creates the project, so the pipeline stays about selling and the staffing is about delivering. A project can also be **internal**: work for the firm itself, such as an internal tool or training, which has no customer and no deal but needs the same staffing and capacity view.

```mermaid
flowchart LR
  O["Opportunity<br/>enters Won"] -->|automatic| X["External project<br/>(company, opportunity)"]
  O -->|automatic| P["Project start process<br/>(08)"]
  U["User, Projects area"] -->|manual| I["Internal project<br/>(no company)"]
  U -->|manual| M["External project by hand<br/>(company, no opportunity)"]
  X --> R["Role needs<br/>required skills + FTE"]
  M --> R
  I --> R
  R -->|"pick"| E["Employees<br/>(09)"]
```

## Terms

| Term | Meaning |
|---|---|
| Project | The work to deliver, with a delivery period, a status and role needs. External or internal |
| External project | A project for a customer. It belongs to one company. Normally it also belongs to one won opportunity and is created by the win; one created by hand, for work that started before the application or without a deal, has no opportunity |
| Internal project | A project for the firm itself. It has no company and no opportunity and is created by a user |
| Suspended | A project that is paused: it keeps its role needs but they do not count for the load, and it can be resumed |
| Delivery period | The start and end date of the project. Every role need of the project covers the whole period |
| Role need | Something the project needs staffed: required skills (and optionally technologies, see `09`) with a share of an FTE for the whole delivery period, filled by one employee. Belongs to a project |
| FTE | Full-time equivalent. 1.0 is a full working week. Shares go in steps of 0.2 |

## Rules

1. **Two kinds.** A project is external or internal. The kind is fixed when it is created.
2. **External projects start with a win.** Moving an opportunity to Won creates its project in the same step as the project start process of `08`, from whichever stage it came. There is at most one project per opportunity. The project takes the opportunity's name, company, owner and its estimated project start and end dates (`project_start_date`, `project_end_date`, required from Proposal). From then on the project holds its own delivery period, which is confirmed during Scheduling; the dates on the opportunity stay as the estimate that was sold. The Project card on the opportunity shows the project's dates next to the estimate.
3. **External projects by hand.** A user can also create an external project in the Projects area, for work that started before the application or came without a deal. It has a company, a name, a lead and a delivery period, and no opportunity and no project start process. It is never suspended automatically.
4. **Internal projects are created by users** in the Projects area, with a name, a lead (a user) and a delivery period, both dates required. They have no opportunity, no project start process and no automatic tasks. Any user can create one.
5. **Status.** A project is active, suspended, completed or cancelled. It is active when created.
   - **Leaving Won suspends.** When the opportunity of a project is reopened or moved to Lost, the project is suspended with the reason "Opportunity no longer won", together with the cancelling of the running process (`08` rule 12). The move asks for confirmation first, saying that the project will be suspended and the process cancelled, with the number of role needs and how many are filled. Nothing is asked when the project has no role needs and no process is running. Winning the opportunity again makes the same project active again with its role needs, and a new process starts.
   - **By hand.** A user can suspend any active project with a reason of at most 5,000 characters, for example when the customer postpones the start, and resume it later. A suspended project is read-only for its dates and role needs.
   - **Complete.** A user can complete an active project. This is final and the project becomes read-only.
   - **Cancel.** A user can cancel a project that has no opportunity, with a reason of at most 5,000 characters. This is final. A project with an opportunity ends by leaving Won, or by completing.
   - Role needs of a project that is not active do not count for the load.
   - An active project whose end date has passed shows a "Past end date" hint in the list and on its page. Nothing completes it automatically.
6. **Delivery period.** The start and end date can be changed while the project is active. The end cannot be before the start. Changing them logs an entry. The task "Confirm the agreed delivery dates" of the project start process can be completed only when both are set.
7. **Roles needed.** Users add role needs to an active project, whether external or internal. Each has at least one required skill, optionally technologies, and an FTE share of 0.2, 0.4, 0.6, 0.8 or 1.0 for the whole delivery period. There is no separate role title: the required skills name the need, for example "Architecture 3+, Azure or AWS". Two people with the same requirements are two role needs. The task "Define the roles needed" can be completed when the delivery period is set and there is at least one role need.
8. **Picking employees.** For each role need the user picks one active employee. The list is limited to employees with every required skill and, when technologies are required, at least one of them (`09`). It shows each one's FTE already booked in the delivery period, so free space is visible. The task "Pick employees for the roles" can be completed when every role need has an employee. Role needs and employees can be changed while the project is active.
9. **Load and warnings.** An employee's load is the sum of the FTE shares of their role needs on active projects whose delivery periods overlap. Overlaps count in full, as in `08`. When the load is above 1.0 at any point, the role need and the employee show an over-allocation warning. A warning is shown and never blocks, in line with the core principle. There is no staffing before the win, so open deals do not count.
10. **Timeline.** Creating a project, completing, suspending, resuming or cancelling it, changing the delivery period, and adding, changing, removing or filling a role need each write a timeline entry on the project. For a project with an opportunity the entries also appear on the opportunity's timeline, so the opportunity page tells the whole story.
11. **Archiving** the opportunity or the company does not change the project. Everybody sees and may change every project, as everywhere else.

## Data

**Project**

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| name | Name | text | Always | The opportunity's name | Trimmed, 1 to 200 characters |
| kind | Kind | choice | Always | | external, internal. Fixed after creation |
| opportunity | Opportunity | opportunity | No | | External only. At most one project per opportunity. Empty for an external project created by hand |
| company | Company | company | External only | The opportunity's company | An internal project has none |
| lead | Lead | user | Always | The opportunity's owner | |
| start_date | Start date | date | Always | The opportunity's project start date | |
| end_date | End date | date | Always | The opportunity's project end date | Not before the start date |
| status | Status | choice | System | active | active, suspended, completed, cancelled |
| status_reason | Reason | text | When suspended or cancelled | | At most 5,000 characters. "Opportunity no longer won" when suspended by leaving Won |
| created_at, ended_at | Created, ended | date and time | System | | |

**Role need** (as in `08`, but on a project)

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| project | Project | project | Always | | An active project |
| fte | FTE share | number | Always | 1.0 | 0.2, 0.4, 0.6, 0.8 or 1.0 |
| required_items | Required skills and technologies | items with a minimum level | At least one skill | | Each with a minimum level from 1 to 4. All skills and one technology must match, see `09` |
| employee | Employee | employee | Before the pick task is completed | | An active employee who meets the required skills and technologies |

New timeline entry types: `project_created`, `project_completed`, `project_suspended`, `project_resumed`, `project_cancelled`, `project_dates_changed`.

## Views

**Navigation.** A new main area, **Projects**, next to Employees.

**Projects.** A table with tabs **Active**, **Suspended**, **Completed** and **Cancelled**, opened on Active. Columns: Name (an external project with the company logo and name, and the label "No opportunity" when it has none), Kind, Delivery period (with "Past end date" on an active project that is over), Staffing (role needs filled of total, and a warning when any is over-allocated), Lead and Status. Filters: kind, lead. Sortable columns, 25 rows per page, as in the other lists. **New project** opens a small form for an internal project or an external one by hand. Empty states follow the existing rules, for example "No active projects. A project starts when an opportunity is won."

**Project page.**
- Header: name, kind, status, lead, the team of the project as a strip of round pictures (`14`), the company and a link to the opportunity and its process for an external project.
- **Delivery period**, editable while the project is active.
- **Roles needed:** one line per role need with its required skills and technologies as small labels, the FTE share, the picked employee and any warning. **Add role** adds a line. **Pick** lists the matching employees, each with the FTE already booked in the period. A line without an employee shows "Not filled" in the warning colour.
- The timeline of the project.
- **Complete project**, **Suspend** (and **Resume** when suspended), and **Cancel project** for a project without an opportunity. Suspending and cancelling ask for a reason.

**Process page.** The Scheduling panel shows the delivery period and the roles needed of the project, with the same controls as the project page (it is the same data, not a copy).

**Opportunity page.** A **Project** card for a Won opportunity: its name, status, the project's dates next to the estimate, how many roles are filled, and a link. The earlier "role needs from Proposal onward" section is gone.

**Employee page.** The projects the employee works on: project, kind, required skills, FTE share and delivery period, with a link to the project, and the FTE booked today.

## Out of scope

More than one project per opportunity, turning an internal project into an external one, completing a project automatically at its end date, budgets, rates and costs, milestones and tasks inside a project, per-role dates, splitting one role need over several people, timesheets, absence, and a planning calendar across projects.

## Assumptions to review

1. A project is a separate entity created by the win, instead of the opportunity itself holding the staffing. **Agreed 9 Dec 2026.**
2. There is at most one project per opportunity, so a second piece of work for the same customer is a new opportunity. **Agreed 9 Dec 2026.**
3. An external project is created automatically by a win. It can also be created by hand with a company and no opportunity, so running projects can be entered without inventing a won deal. **Agreed 9 Dec 2026, changed from "cannot be created by hand".**
4. The project takes a copy of the opportunity's dates at the win and then keeps its own, so the project can move without rewriting what was sold. **Agreed 9 Dec 2026.**
5. When the opportunity leaves Won its project is suspended, after a confirmation, and winning again makes the same project active again instead of creating a second one. **Agreed 9 Dec 2026, with "suspended" instead of "cancelled".**
6. An internal project is created by any user, has a lead, and has no project start process. **Agreed 9 Dec 2026.**
7. A project is active, suspended, completed or cancelled. Suspended is the one status for being paused, automatically or by hand, with a reason; "on hold" is not a separate status. Completing is manual and final, and cancelling is for projects without an opportunity. **Agreed 9 Dec 2026.**
8. Staffing before the win is not possible: there are no pencilled-in role needs, and the load counts active projects only. This replaces `08` assumption 20. Remarks about staffing on an open deal go in an ordinary note on the opportunity. **Agreed 9 Dec 2026.**
9. A project's timeline is its own, and for a project with an opportunity its entries also show on the opportunity. **Agreed 9 Dec 2026.**
10. The Projects area has the same shape as the other lists, and the Scheduling panel of the process shows the project's data rather than a copy. **Agreed 9 Dec 2026.**
