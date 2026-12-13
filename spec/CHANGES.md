# Spec changes

The spec was frozen at version 1.0 on 2026-11-20. Any change to a file in `spec/` after that date is logged here, newest first. Each change also gets its own git commit, separate from code changes.

An entry says what changed and why. If the change came from something the build revealed (a gap, a contradiction, an unclear rule), say what you ran into.

## Entry format

### YYYY-MM-DD: short title
- **File:** which spec file and section
- **Change:** what it said before and what it says now
- **Why:** what made the change necessary

## Log

### 2026-12-13: process specs get their own folder
- **File:** new folder `spec/processes/` with `process-index.md`, `process-project-start.md`, `process-proposal-review.md`, `process-lost-deal-follow-up.md` and `process-rfp-response.md` (was `15-rfp-response.md`); `08-processes.md`; `10-process-types.md`; `15-process-catalogue.md`; `00-overview.md`; `scripts/check-docs-diagrams.js`
- **Change:** every process type gets its own file in `spec/processes/`, named `process-<type>.md`, with `process-index.md` as the list. The rules that every process shares stay in `08-processes.md`, `10-process-types.md` and `12-guided-tasks.md`. The three existing types (project start, proposal review, lost deal follow-up) were moved into the folder the same day: `08` keeps the shared rules and, for each project start rule, a short pointer with the same number, so a reference such as "`08` rule 12" still finds its rule; `10` keeps what every type shares. The numbered files do not grow with every new process.
- **Why:** requested on 2026-12-13, because the numbered list of specs would be cluttered by 30 or more processes in the end.

### 2026-12-13: new spec 15, the RFP response process (decided in an interview)
- **File:** new `processes/process-rfp-response.md` (first file of the new folder `spec/processes/`, see the entry of 2026-12-13 below) and `processes/process-index.md`; `00-overview.md`; `01-data-dictionary.md` (the opportunity field `rfp`, the process type and stages)
- **Change:** a fourth process type, RFP response, for a formal tender, with the stages Qualify, Ask questions, Reply and Present. An RFP flag on the opportunity starts it when ticked in the New opportunity form or on an open opportunity, and is locked while the process runs. The firm decides bid or no-bid as a panel of at least two people with a joint assessment (fit, requirements and chance of winning, each rated with a reason), and a no-bid cancels the process. Due dates are counted from key dates entered when the process starts (the submission deadline at least 14 days away, a hard rule), which `10` does not have. Tasks counted from the submission deadline escalate after 1 day. A lost opportunity cancels the process, a won one does not. The board and the list get an RFP label and an RFP filter.
- **Why:** requested on 2026-12-13: a formal RFP reply as a second process, always attached to an opportunity that goes through the buckets. The decisions came from an interview of 37 questions; the options that were rejected, and why, are in the table of the spec.
- **Not yet changed:** `10-process-types.md` (the other session edits it) and `03-views-and-interactions.md` get a pointer when the spec is reviewed, so that this change does not collide with other edits of `10`.

### 2026-12-11: process catalogue (new spec 15, ideas)
- **File:** new `15-process-catalogue.md`; `00-overview.md` (one paragraph)
- **Change:** new file that lists 28 processes in six groups (win the deal, start the work, deliver and bill, close and grow, internal and compliance, people and teams), each with a status (Built or Idea), a short and a long description. Three are Built (project start, proposal review, lost deal follow-up); the other 25 are ideas. It says which ideas need something the engine does not have yet (a start on a date or event, an approval outcome, a process without an opportunity) and that billing means coordinating the work, not holding invoices. It changes no rule and no code.
- **Why:** requested on 2026-12-11. The user wants to show the potential of the process engine to an audience, so the ideas are kept in the spec folder and in git instead of only in a conversation. A read-only sample page in the tool is possible later and not decided.

### 2026-12-11: the appearance is one setting for the whole application
- **File:** `05-design-brief.md`, Appearance; `03-views-and-interactions.md`, Navigation and header
- **Change:** the theme and the options are saved in the database as one setting for the whole application, no longer in a cookie of the browser. The browser keeps a copy so the page does not flash the default look. Someone who opens the application at another address or on another device sees the chosen look at once.
- **Why:** the choice had to be made again at every address (localhost, each preview, production) and on every device, because a cookie belongs to one address. The application has no login, so a setting per user would not have worked either: the acting user is itself only a cookie, and switching it would have changed the colours.

### 2026-12-11: the first real responses, and what they changed in the spec
- **File:** `13-akta-company-data.md`, Akta location (`market_served`, `offices`), Akta technology (`ai_maturity`), Cost
- **Change:** the first real profiles (two companies) matched the field lists, with these additions: `market_served` also has `markets` (a list of regions), an office has a `street_address`, and `ai_maturity` has a description and a scale. The first three are shown on the card, the scale is kept and not shown. The real answers also carry `akta_rank` and `logo_url` in the firmographic block, which are kept and not shown, because showing a logo would make browsers load images from another service (spec/04). A company can have no NAICS and SIC lists, which the card handles. The real cost of a profile was 9.0 credits, not 9.5; the 9.5 stays the expected cost.
- **Why:** the check against a real response that the spec asked for.

### 2026-12-11: a domain search shows only exact matches
- **File:** `13-akta-company-data.md`, rule 4
- **Change:** a search by domain shows only the companies whose website has exactly that domain. When none has it, the closest results are shown and the dialog says so.
- **Why:** the first real lookup (canva.com) returned 25 companies, the right one first and similar names after it. Showing all of them would turn every confirmation into a list to read.

### 2026-12-11: AKTA profile agreed, with one field corrected and the API details recorded
- **File:** `13-akta-company-data.md`, status line, Akta location (`market_served`), the note on the field lists
- **Change:** the spec is agreed for building. `market_served` is a yes/no (`is_global`) and not text, because that is what akta.pro returns. The note on the field lists now says they were compared with the example response in akta.pro's documentation. The technical facts found in the documentation (base address, the `x-api-key` header, the free search answering 204 for no match, 400 for an unknown company on the paid request, 401 and 403 for key and plan problems) go into `docs/`, not into the spec.
- **Why:** building started. The comparison with the documented example found one difference.

### 2026-12-11: employee pictures and the team of a project (new spec 14, agreed)
- **File:** new `14-employee-pictures.md`; `00-overview.md`; `08-processes.md`, Employee table; `11-projects.md`, Project page
- **Change:** new draft spec. An employee can have one picture, uploaded by any user, shown as a round thumbnail wherever the employee is named, with an initials circle when there is none. The employees picked on the role needs of a project show as a team strip of round pictures next to each other on the project page, in the Projects list and on the Project card. The Employee table in `08` gets a picture field, and the project page header in `11` mentions the strip.
- **Why:** requested on 2026-12-11: profile pictures for the employees, and a project showing its scheduled people as a team.

### 2026-12-11: the process page has a column of steps, not a stepper
- **File:** `10-process-types.md`, Process models and Process page; `08-processes.md`, Process page
- **Change:** "the stepper" and "under the stepper is the process map" became "the column of steps (`12`)" and "below the column and the step is the process map". The Process models area is reached from a link at the top of the overview and of the models page.
- **Why:** slice 16c replaced the three-stage stepper by the column of steps in `12`, so the sentences that placed the map under the stepper had nothing to point at. The map keeps its meaning: the diagram of the model, with status.

### 2026-12-10: process types, how a start by hand and the cancel reasons work
- **File:** `10-process-types.md`, rules 3, 4 and 6; `01-data-dictionary.md`, process_stage
- **Change:** rule 3 names the cancel reasons ("Opportunity no longer won" or "no longer lost") instead of "no longer in <stage>", says that only the process of the type that stage starts is cancelled, and says what Won to Lost does. Rule 4 says when Start process is offered (open opportunity: not Won, not Lost, not archived) and that a type with an independent review asks who does it, someone other than the owner. Rule 6 says the database refuses it too, and that an open review's assignee cannot become the owner. The data dictionary lists the stages of every type and the independent_review mark.
- **Also:** `08-processes.md`, rule 2 and assumption 3: "no other process" became "no other project start", so a proposal review or a lost deal follow-up of a company does not make its first win an existing client.
- **Why:** building slice 17 showed gaps. "In <stage>" did not match the wording the first process already used. Without a rule for Won to Lost, the follow-up could cancel the project start by accident. Proposal review starts with a task that needs a reviewer who is not the owner, and the spec did not say who.

### 2026-12-10: a stage completes by itself
- **File:** `08-processes.md`, rule 5 (Completing a stage)
- **Change:** completing a stage was a deliberate action ("Complete stage"), allowed when no mandatory task of the stage was open. Now the stage completes by itself when its last open mandatory task is done or skipped, the next stage is checked the same way, and completing the last stage completes the process. The button stays only as a fallback for a stage that is ready but did not advance.
- **Why:** building the process page showed that after the last mandatory task there was nothing left to decide, so the extra click had no purpose and the process looked stuck on a finished stage.

### 2026-12-10: AKTA profile looks the company up first, by domain
- **File:** `spec/13-akta-company-data.md`, rules 3 and 4, the cost note and the tests
- **Change:** before the paid request, the dialog runs akta.pro's free company search, by domain when the company has a website, and shows the match (name, website, product category) with "Is this the company?". The paid request then uses akta.pro's own id of that company. A company without a website is offered a website field first, with the name search as the fallback. The daily search limit of the plan is mentioned.
- **Why:** a company name is ambiguous (many companies are called Canvas), and since a profile is fetched once and never refreshed, a wrong match is expensive. The company search is free (`credits_consumed` is always 0 in akta.pro's documentation, read 2026-12-10), so looking first costs nothing.

### 2026-12-10: AKTA profile from akta.pro (draft)
- **File:** new `spec/13-akta-company-data.md`; `spec/01-data-dictionary.md` (relation row, timeline entry type `akta_profile`, and the company field `industry` changes from free text to a choice from the Industry list); `spec/00-overview.md` (one paragraph)
- **Change:** new draft spec. A person asks the data service akta.pro for the AKTA profile of a company with a button, on the company page or with Create and get AKTA profile in the Add company form, after a confirmation that names the credits (about 9.5). It is never automatic and never refreshed. Six sections (firmographic, business model, company assessment, industry, location, technology) are stored in six separate records per company and shown in a card on the company page. Size, website, industry, country and city are copied into the company's own fields, only when empty. The industries that akta.pro returns are added to a new Industry list, which the company's industry field now picks from; industries already typed become entries without a code. A free Remove AKTA profile action lets a wrong profile be replaced. A monthly credit limit of 95 credits, counted by the application from an Akta request log, stops a call in a loop from running up a bill. Two questions are left open in the file.
- **Why:** sellers want to know what a client is, how big, where, how it earns money and what its risks are, without searching the web. akta.pro's documentation (read 2026-12-10) lists the sections at 0.5 to 2 credits each and a free company search; it has no complete industry list, only a search, so the list grows from the profiles. A Claude agent with web search was considered and not chosen for now, because a data service returns the same fields every time. The industry field becomes a choice because the user asked to take over akta.pro's industry list.

### 2026-12-10: Lists open the way they were left
- **File:** `03-views-and-interactions.md`, new section "Remembered lists"
- **Change:** a list used to open on its defaults every time (the opportunity list, "My opportunities"). Now the last view, filters, tabs and sort of each list are kept in the browser per user and used when the list is opened from the header, the logo or a "Back to" link. A bare address still means the defaults.
- **Why:** a user who prefers the board, or looks at everyone's opportunities, had to choose it again on every visit.

### 2026-12-10: appearance in the views spec
- **File:** `spec/03-views-and-interactions.md`, Navigation and header
- **Change:** Settings is now described as including Appearance, and the header marks the current page. Both were built with the themes (entry "appearance themes") but only `05` described them.
- **Why:** found when checking that the new Appearance section was reflected in the spec: the Settings page and the header are views, so `03` has to say what they contain.

### 2026-12-10: appearance themes
- **File:** `spec/05-design-brief.md` (Components, new section "Appearance", Colour has meaning), `CLAUDE.md` (Conventions)
- **Change:** the brief said "library defaults and no custom theme" and "colour is used for status and nothing else". It now offers eight light themes (Mono, Mono Contrast, Slate, Ocean, Teal, Forest, Sunset, Plum) and five options (corners, density, page background, table style, font), chosen in Settings and stored in a browser cookie. A theme's accent colour is allowed besides status colour; status colours are the same in every theme. The interface stays light only: a dark theme was considered and left out on purpose.
- **Why:** requested by the user, who finds the layout too basic and wants a bit more style while keeping the structure.

### 2026-12-09: guided tasks spec 12 reviewed and agreed
- **File:** `spec/12-guided-tasks.md`, `spec/08-processes.md` (status line, Process page), `spec/01-data-dictionary.md` (Company), `spec/07-deferred-and-open.md`, `spec/00-overview.md`
- **Change:** all ten assumptions of `12` reviewed and agreed. Changes from the review: (1) the process page is built around the step, with a column listing all steps and their status, a focus area for the selected task, and a Collected so far overview as one of the steps (new rules 12 and 13); (2) data with a life beyond the process goes on a record, data that only proves a step stays on the task (rule 5); (3) the win message tasks ask for the pasted text of the email that was sent, in an empty box with a grey hint, below the draft with Copy buttons; (4) the company gets three optional fields, `invoice_email`, `customer_reference` and `payment_term_days`, filled in by the invoicing task; more than one invoice email per company is deferred; (5) no file or link for the signed contract in this version.
- **Why:** the user asked for guided steps like most systems, compared a data container per process with one form per step, and wanted both the whole picture and a clear current step.

### 2026-12-09: guided tasks (draft)
- **File:** new `spec/12-guided-tasks.md`; `spec/08-processes.md` (rule 8, Out of scope)
- **Change:** a template task can have a form (a field list) or a widget (a named screen part) with a completion rule, so a process guides the user through the data of a step before it completes. The nine tasks of project start get their forms, widgets and rules. The out-of-scope line "data capture inside a task beyond what is described" now points to `12`.
- **Why:** the user pointed out that the processes only complete steps, while most systems guide you through forms or widgets first, and that such forms belong to the process definition. `12` is a draft with ten assumptions still to review one by one.

### 2026-12-09: projects spec 11 reviewed and agreed
- **File:** `spec/11-projects.md`, `spec/08-processes.md` (status line, rule 12), `spec/00-overview.md`, `spec/01-data-dictionary.md`
- **Change:** all ten assumptions of `11` reviewed and agreed. Three changes came out of the review. (1) An external project can also be created by hand, with a company and no opportunity, for work that is already running; the opportunity is optional for an external project. (2) Leaving Won **suspends** the project instead of cancelling it, after a confirmation that names the role needs and the running process, and winning again makes the same project active. The statuses are active, suspended, completed and cancelled; suspended can also be set by hand with a reason. (3) Added a "Past end date" hint on active projects whose end date has passed, a Suspended tab in the Projects list, and the entry types `project_suspended` and `project_resumed`. Rule 12 of `08` now mentions the confirmation and the suspended project.
- **Why:** the user pointed out that running projects need a way in without inventing won opportunities, that moving a won deal back should ask first, and that the paused state is "suspended", which can come back.

### 2026-12-09: projects, with staffing on the project (draft)
- **File:** new `spec/11-projects.md`; `spec/08-processes.md` (Terms, rules 16 to 20, Role need data, Views, assumptions 14 and 20); `spec/09-employee-skills.md` (Views); `spec/00-overview.md`; `spec/01-data-dictionary.md`; `spec/03-views-and-interactions.md`
- **Change:** a won opportunity now creates a **project**, external (from the win) or internal (created by hand, no company). The delivery period and the role needs belong to the project, not to the opportunity. A Projects area is added to the menu. Staffing before the win, with pencilled-in role needs from Proposal, is removed, so the load counts active projects only. Rules 16 to 20 of `08` now point to `11`, and assumptions 14 and 20 are marked replaced.
- **Why:** the user asked for a project as its own entity after the win, so that staffing is tied to the work and internal work can be staffed too. The user chose to staff only after the win. `11` is a draft with ten assumptions still to review one by one.

### 2026-12-09: Employees become a main area
- **File:** `spec/03-views-and-interactions.md` (Navigation), `spec/08-processes.md` (Navigation, Employees), `spec/09-employee-skills.md` (Views, Employee list)
- **Change:** the employee list was a section in Settings, showing each employee's three highest items. It is now a main area, Employees, in the menu next to Contacts, showing all skills and technologies of each employee with their levels. Skills and technologies stay in Settings.
- **Why:** found when the user tried the build. In Settings the list was easy to miss, only three skills showed, and the way to add skills (the employee page) was hard to find. An overview of employees and their skills is something people look at, not something they configure.

### 2026-12-09: progress counts skipped mandatory tasks
- **File:** `spec/08-processes.md`, Views, Processes overview (Progress column)
- **Change:** progress was "mandatory tasks done of total". It is now "mandatory tasks done or skipped, out of all mandatory tasks".
- **Why:** found while building the process screens. A mandatory task that is skipped with a reason lets the stage be completed (rule 9 and rule 5), so counting only done tasks would leave a finished stage at, for example, 2 of 3 forever.

### 2026-12-08: processes, skills and process types agreed
- **Files:** `spec/00-overview.md`, `spec/07-deferred-and-open.md`, and the status lines of `08`, `09` and `10`.
- **Change:** `00` has a short section on the next version and two glossary terms. `07` narrows "a global task list" to next actions, because process tasks have My tasks. The three drafts change from DRAFT to AGREED.
- **Why:** the user reviewed every assumption of the three drafts. Nothing is built yet, and `plan.md` still needs the build slices.

### 2026-12-08: views point to the process screens
- **File:** `spec/03-views-and-interactions.md`: navigation, opportunity page, company page and timeline.
- **Change:** added Processes, My tasks, employees and skills to the navigation, and the Processes card, the role needs and the process timeline entries to the pages. The screens themselves stay described in `08`, `09` and `10`.
- **Why:** the process, skills and process types drafts were agreed in review.

### 2026-12-08: data dictionary points to the process and skills entities
- **File:** `spec/01-data-dictionary.md`: relations, the project dates, the timeline entry types and three enumerations.
- **Change:** added the relations opportunity to process, opportunity to role need and employee to item, the process timeline entries, and the process and skill enumerations. The fields themselves stay in `08`, `09` and `10`, so there is one place for each. `project_start_date` is noted as the delivery period.
- **Why:** the process, skills and process types drafts were agreed in review.

### 2026-12-08: delivery period reuses the project dates of the opportunity
- **File:** `spec/08-processes.md`: the Delivery period term, rule 16, the Process data and assumption 14.
- **Change:** no separate delivery start and end. The delivery period is the opportunity's estimated project start and end date, required from Proposal in `01`. The two fields on the Process are removed.
- **Why:** the opportunity already has these dates. A second copy would drift. Found while folding the drafts into `01`.

### 2026-12-08: process types spec 10 fully reviewed
- **File:** `spec/10-process-types.md`: assumptions 2 to 6 and 8 marked as agreed.
- **Change:** all 8 assumptions are agreed. The task lists of the two extra types stay examples.
- **Why:** the user confirmed these in review.

### 2026-12-08: process type assumptions 1 and 7 agreed
- **File:** `spec/10-process-types.md`: assumptions 1 and 7 marked as agreed.
- **Change:** none to the rules. Process types are defined in code. Users can run or cancel a process, and change only what the process allows.
- **Why:** the user confirmed this in review.

### 2026-12-08: skills spec 09 fully reviewed
- **File:** `spec/09-employee-skills.md`: assumptions 8 and 9 marked as agreed.
- **Change:** all 11 assumptions are agreed.
- **Why:** the user confirmed these in review.

### 2026-12-08: starting technologies changed, assumptions 7, 10 and 11 agreed
- **File:** `spec/09-employee-skills.md`: the starting technologies, the examples that used Java and .NET, and assumptions 7, 10 and 11; `spec/08-processes.md`: the example in rule 17.
- **Change:** the technologies are Azure (including the .NET stack and other services), AWS, Google Cloud Platform, OutSystems and Mendix. Java and a separate .NET are gone. Frontend skills are missing, on purpose.
- **Why:** the user chose this list and accepted that it is too simple.

### 2026-12-08: six skills assumptions agreed
- **File:** `spec/09-employee-skills.md`: assumptions 1 to 6 marked as agreed.
- **Change:** level 4 is Expert; required skills have a minimum level; all skills and any one technology must match; the pick list is ordered by the sum of levels; skill changes are not logged; skills are deactivated, not deleted.
- **Why:** the user confirmed these in review. No wording of the rules changed.

### 2026-12-08: process spec 08 fully reviewed
- **File:** `spec/08-processes.md`: assumptions 1, 2 and 21 marked as agreed.
- **Change:** all 24 assumptions are now agreed. The message wording stays an example to replace.
- **Why:** the user confirmed these in review.

### 2026-12-08: win tasks, messages and template agreed
- **File:** `spec/08-processes.md`: assumptions 11, 12, 13, 22 and 23 marked as agreed.
- **Change:** both win communication tasks stay mandatory; messages are a prefilled text with a copy button; three stages and nine tasks stay; the template tasks are good enough for the prototype.
- **Why:** the user confirmed these in review. No wording of the rules changed.

### 2026-12-08: staffing may start before the win
- **File:** `spec/08-processes.md`: terms, rules 16 to 20, the Role need data, assumptions 14 and 20, out of scope.
- **Change:** role needs and the delivery period now belong to the opportunity and can be set from Proposal onward. Pick lists show confirmed (Won) and pencilled-in (Proposal, Negotiation) FTE as two figures, and the warning follows the total. Role needs do not count when the opportunity is Lost or back in New or Qualified.
- **Why:** the user wants staffing to start before the win. `01` (opportunity fields) and `03` (opportunity page) still need the matching change when the draft is folded in.

### 2026-12-08: four more process assumptions agreed
- **File:** `spec/08-processes.md`: assumptions 8, 9, 10 and 15 marked as agreed.
- **Change:** no reopening of completed stages or processes; the template is fixed; My tasks shows process tasks only; employees are a separate list from users.
- **Why:** the user confirmed these in review. Assumption 20 (staffing only after the win) was rejected and is still being redesigned.

### 2026-12-08: four staffing assumptions agreed
- **File:** `spec/08-processes.md`: assumptions 16 to 19 marked as agreed.
- **Change:** a role need covers the whole delivery period and has one employee; capacity is 1.0 FTE per person; over-allocation is a warning only; booked FTE counts overlapping role needs in full.
- **Why:** the user confirmed these in review. The FTE step stays 0.2 as in the rules; 0.1 was raised and is not decided.

### 2026-12-08: five process assumptions agreed
- **File:** `spec/08-processes.md`: assumptions 3 to 7 marked as agreed.
- **Change:** a company is new when it has no other running or completed process; calendar days; escalation after 3 days as a flag only; mandatory tasks can be skipped with a reason; leaving Won cancels the running process.
- **Why:** the user confirmed these in review. No wording of the rules changed.

### 2026-12-08: processes are open to every user
- **File:** `spec/08-processes.md`: one more assumption.
- **Change:** the draft now says that every user sees and may change every process, task, assignment and employee.
- **Why:** the user decided that for now everybody sees everything. It follows the overview ("everyone has the same rights") and the deferred roles and permissions in `07`.

### 2026-12-08: history of a process, current stage with open tasks, and three more timeline entries
- **File:** `spec/08-processes.md`: rules 4 and 15, the timeline entry types, the Processes overview columns and the Process page; `spec/10-process-types.md`: the Process page.
- **Change:** the overview now shows the current stage with its open tasks and the next due date, instead of only the next due task. The process page gets a History section that shows, for every process, running or finished, each stage's start, end and duration, each task's planned and actual date and who did it, and the events in between. Three timeline entry types were added so the history is complete: `task_reassigned`, `task_due_date_changed` and `process_owner_changed`, and the owner of a running process can now be changed.
- **Why:** the user wants to see where a process is now, and for a completed process how it actually ran. The earlier draft had the data but no view that showed it, and it did not log reassigning, due date changes or owner changes.

### 2026-12-08: simpler project start with three stages
- **File:** `spec/08-processes.md`: purpose, diagram, terms, rule 6, the template, the stage values, the process page and assumption 13; `spec/10-process-types.md`: the stages of project start.
- **Change:** project start has three stages, Kickoff, Scheduling and Start, and nine tasks, instead of four stages and thirteen tasks. Setup and Handover are merged into Start. Dropped: planning the kickoff meeting, confirming contacts and roles, introducing the account manager, the security check and the satisfaction check. The only task for a new customer is registering the customer for invoicing.
- **Why:** the user wants the example process kept simple, and agreed to the proposed reduction.

### 2026-12-08: draft for process types and how processes are shown
- **File:** new file `spec/10-process-types.md`; `spec/08-processes.md`: a pointer at the top, the process data (type) and the opportunity page view.
- **Change:** the application gets process types. A type has a trigger, stages and a template. Two types were added next to project start: Proposal review (started by hand, with a review that must be done by someone other than the process owner) and Lost deal follow-up (starts when an opportunity is lost). The views are generalised for all types: a Type column and filter in the overview, a read-only Process models area that draws each type from its template, a process map with status on every task, a Processes card on the opportunity page, and the type on each line of My tasks. It is a draft with eight assumptions.
- **Why:** requested by the user, who wants the specs to cover how processes are seen in the application, with at least one or two more processes next to the first. The two examples cover a manual start and an independent review.

### 2026-12-08: software development, UX design, and AI-driven development kept apart
- **File:** `spec/09-employee-skills.md`: the starting skills and assumptions 8 to 11.
- **Change:** two skills were added to the starting list: Software development and UX design. AI-driven development stays its own skill, so the general skill of building software, the technologies someone builds with, and the experience with AI-driven development are three separate things on an employee. A developer need can combine all three.
- **Why:** requested by the user, who wants an employee's technology stack kept separate from how experienced they are with AI-driven development.

### 2026-12-08: skills replace delivery roles
- **File:** `spec/08-processes.md`: terms, rules 17 and 18, the data for employees and role needs, the Scheduling panel and the Employees list; `spec/09-employee-skills.md`: diagram, rule 5, the starting skills, the role need view and assumptions 7 and 8.
- **Change:** the separate list of delivery roles (developer, architect, project manager and so on) is removed. A role need now names what it needs by required skills, with optional technologies, and must have at least one required skill. Employees no longer have delivery roles. Project management was added to the starting skills.
- **Why:** the skills list now covers the same ground as the delivery roles, so having both was duplication. The user chose to combine them.

### 2026-12-08: technologies next to skills, matched as any one of
- **File:** `spec/09-employee-skills.md`: purpose, diagram, terms, rules 4, 5, 6 and 7, the provisional lists, the data, the views, out of scope and assumptions 3, 9 and 10; `spec/08-processes.md`: the pick rule and the role need data.
- **Change:** the list of skills becomes a list of items with a kind, skill or technology. Both are rated 0 to 4 in the same place on an employee. A role need can require skills and technologies. An employee must have every required skill and at least one of the required technologies, so "an architect with Java or .NET" is one role need. Five starting technologies were added: Java, .NET, Mendix, Azure and AWS.
- **Why:** the user wants a technology stack as a prerequisite, and wants it rated in the same list as the skills.

### 2026-12-08: provisional skills list is broad areas, not languages
- **File:** `spec/09-employee-skills.md`: the provisional skills list, the term Skill, and assumptions 6 to 8.
- **Change:** the starting list of thirteen skills, mostly programming languages and cloud products, is replaced by seven broad areas: Business analysis, Digital transformation, AI-driven development, Architecture, Testing, Cloud and infrastructure, and Security. A new assumption notes that skills and delivery roles overlap.
- **Why:** the user pointed out that with AI-driven development the programming language matters less, and chose these areas. Infrastructure and security are two skills so that a role need can ask for one without the other.

### 2026-12-08: draft for employee skills, and required skills on role needs
- **File:** new file `spec/09-employee-skills.md`; `spec/08-processes.md`: the pick rule (18), the role need data, the Scheduling panel and the out-of-scope list.
- **Change:** employees get skills with a level from 0 to 4 (none, novice, intermediate, advanced, expert), kept simple: no CVs, no history, no certifications. A role need can require skills, each with a minimum level (1 by default), and its pick list then shows only the employees who have the delivery role and every required skill. Skills are a list in Settings, like propositions. It is a draft with seven assumptions to review.
- **Why:** requested by the user. Scheduling needs to offer only employees who have the skill a project needs. Skills are data kept in the tool, not a process.

### 2026-12-08: simpler scheduling with role needs and picked employees
- **File:** `spec/08-processes.md` (still a draft): terms, the Scheduling tasks in the template, rules 16 to 20, the data for employees and role needs, the views, the out-of-scope list and assumptions 13 to 23.
- **Change:** the first scheduling draft had resources, assignments with their own dates and days per week, weekly load strips and a Resources area. It is replaced by: the users list the delivery roles the project needs, each with an FTE share in steps of 0.2 over the whole delivery period, and then pick one employee for each role. Employees are a list in Settings. Over-allocation is still a warning. There is no Resources area and no weekly overview.
- **Why:** the user wanted scheduling kept simpler for now.

### 2026-12-08: scheduling, resources and prefilled win messages
- **File:** `spec/08-processes.md` (still a draft): a new stage, new rules 16 to 21, a new section "Win communication messages", the data for resources and assignments, the views for scheduling and a Resources overview, and assumptions 13 to 22.
- **Change:** the process now has four stages: Kickoff, Scheduling, Setup and Handover. In Scheduling the users enter the agreed delivery dates and assign resources (the firm's delivery people, kept in their own list) with days per week. Over-allocation and assignments outside the dates are shown as warnings and never block. A Resources overview shows each resource's load for the next 12 weeks. The two win communication tasks offer a prefilled, editable message with a copy button.
- **Why:** requested by the user. The first step of delivery mode is communicating the win, and the next very important one is scheduling: assigning resources to the client for the agreed dates.

### 2026-12-08: win communication in the project start template
- **File:** `spec/08-processes.md`: the template table and the assumptions.
- **Change:** the template of the project start process begins with two mandatory tasks for every win: announce the win internally (due after 1 day) and communicate the win to the customer (due after 2 days). Two assumptions were added.
- **Why:** requested by the user as the first real step of delivery mode.

### 2026-12-08: every win starts a project start process, new customers get extra tasks
- **File:** `spec/08-processes.md` (still a draft): the whole file, mainly purpose, terms, rules 1, 2, 12 and 14, the template, the process data, the views, and the assumptions.
- **Change:** the earlier revision on the same day started a process only when a Prospect became a Customer. It now starts a process on every win, called project start. The tasks for onboarding a new customer are included only when the company has no other running or completed process. Leaving Won cancels the running process again, as in the first draft.
- **Why:** the user pointed out that a project still has to be started and delivery has to begin after any win, also for an existing client. Only the customer onboarding is specific to a new customer.

### 2026-12-08: onboarding starts only for a new customer
- **File:** `spec/08-processes.md` (still a draft): purpose, diagram, terms, rules 1, 2, 3, 12 and 14, the process data, the views, and the assumptions.
- **Change:** the draft started an onboarding process whenever an opportunity was won. It now starts one only when winning turns a Prospect into a Customer. A won opportunity for an existing customer starts no process. A process belongs to the company, and reopening or losing the opportunity no longer cancels it.
- **Why:** the user pointed out that an existing client does not need onboarding. This follows the relationship promotion rule in `02`, and since a Customer never becomes a Prospect again, re-winning the deal cannot start a second process.

### 2026-12-07: draft for processes, process overviews and my tasks
- **File:** new file `spec/08-processes.md`. No existing spec file is changed yet.
- **Change:** a draft of a customer onboarding process that starts when an opportunity is won (three stages, template tasks, tasks added by sellers, escalation of overdue mandatory tasks), a Processes overview with running, completed and cancelled processes, a process page, and a My tasks list. It is marked DRAFT and lists nine assumptions to review. When agreed, the parts are folded into `00`, `01` and `03`, and the deferred item "A global task list across all opportunities" in `07` is narrowed to next actions.
- **Why:** requested by the user: the application should show process overviews and personal tasks, and a Won opportunity is the natural start of the first process. It is also a way to learn how a process engine fits an application.

### 2026-11-23: timeline detail limit is 11,000 characters
- **File:** `spec/01-data-dictionary.md`, "Timeline entry", detail row
- **Change:** the entry from earlier today set the limit of a timeline entry's detail at 6,000 characters. It is 11,000.
- **Why:** writing the tests showed that one entry can hold two texts of a person: completing a next action of type Other writes the action's note and the outcome note into the same entry, each up to 5,000 characters. A 6,000 limit would have refused a case the spec allows.

### 2026-11-23: proposition names are unique
- **File:** `spec/01-data-dictionary.md`, "Proposition", name row
- **Change:** a proposition name must be different from every other proposition's name, active or not, ignoring case and surrounding spaces. Adding or renaming to a name that is already taken is refused with a message. The spec did not say.
- **Why:** the settings page was built without a rule, and two propositions with the same name would look identical in every select on an opportunity. The user chose to refuse duplicates.

### 2026-11-23: limit free text to 5,000 characters
- **File:** `spec/01-data-dictionary.md` (closing note, next action note, outcome note, note text, timeline detail), `spec/04-data-handling.md` (Validation)
- **Change:** the spec limited only names (200 characters). Free text now has a limit: a note, a closing note, the note of a next action and an outcome note are at most 5,000 characters, and a timeline entry's detail at most 6,000 (the 5,000 of user text plus the system's wording). A longer text is refused with a message, never cut off.
- **Why:** the security audit found that nothing limited free text, so one note could hold up to about 1 MB and slow every page that shows it. The user chose 5,000 characters. The 200-character limit on optional fields such as website and industry is still undecided, see `plan.md`.

### 2026-11-23: serve company logos through the app, with a long cache
- **File:** `spec/04-data-handling.md`, "Company logos"
- **Change:** logos were loaded by each browser straight from Logo.dev, with a browser-side key. The app's server now fetches each logo once and serves it with a 30-day cache (1 day for "no logo"). Browsers never contact Logo.dev, and the key stays on the server.
- **Why:** the user asked not to waste the service's request quota. Loading from every browser meant new requests for each user, device and cleared cache, sent the key to the browser, and let the service see who views which company. Caching on the server keeps it to about one request per domain per month. Permanent copies in the database were not chosen, because the service's terms do not say whether storing logos is allowed.

### 2026-11-23: real company names in the seed data
- **File:** `spec/06-seed-requirements.md`, introduction
- **Change:** it said all seed data is fictional and no real company appears in it. It now says the company names and websites are real Fortune 500 companies, and everything else (people, emails on example domains, phones, opportunities, values, notes, timelines) stays fictional.
- **Why:** company logos (see the entry "company logos") are found from a real website domain. Invented companies never have a logo, so the logos could not be seen working. The near-duplicate pair of companies is now FedEx and FedEx Freight.

### 2026-11-23: company logos
- **File:** `spec/01-data-dictionary.md` (derived value `logo_domain`), `spec/03-views-and-interactions.md` (new section "Company logos"), `spec/04-data-handling.md` (new section "Company logos"), `spec/05-design-brief.md` (colour exception and new section "Company logos"), `spec/07-deferred-and-open.md` (deferred list)
- **Change:** added company logos. A logo is found from the domain of the company's website with Logo.dev, nothing is stored, and a neutral letter square is shown when there is no logo. Logos appear in the company list, the opportunity and contact lists, the board cards, the record page headers, the dialogs where a company is chosen or named, and search results. Logos are the one exception to "colour is used for status only". Version 1 did not have logos at all.
- **Why:** requested by the user, who wants records recognised at a glance, as in HubSpot. Logo.dev was chosen because the free Clearbit logo service has been shut down and Logo.dev is its official replacement. Storing copies, uploads and lookups by name were left out on purpose, see the deferred list.

### 2026-11-20: clarify closing and the skip rule
- **File:** `spec/02-stages-and-rules.md`, "Stage gates" rules and "Closing and reopening"
- **Change:** added two rules. Lost asks only for its own gate and the gate of New, and Won from an open stage asks for the gates of every stage up to Negotiation. A direct move between Won and Lost needs a new closing reason. Reopening now also clears the closing reason and closing note, not only the closed date.
- **Why:** building the stage rules showed that the skip rule, read literally, makes a move from New to Lost ask for Qualified, Proposal, Negotiation and even Won, which is nonsense for a lost deal. The spec also did not say what happens to the closing reason on reopening. The seed data already assumes it is cleared and kept in the timeline.

### 2026-11-20: move reference images to spec/references/
- **File:** `spec/05-design-brief.md`, first section; the 7 HubSpot reference images moved from `screenshots/` to `spec/references/`
- **Change:** the design brief pointed to `screenshots/` for layout references; it now points to `spec/references/`.
- **Why:** `.gitignore` ignores `screenshots/` (Playwright test output), so new reference images there would be ignored and would mix with test output. References belong with the spec.

### 2026-11-20: lowercase screenshots folder name
- **File:** `spec/05-design-brief.md`, first section (layout references)
- **Change:** the reference folder was named `ScreenShots/`; it is now `screenshots/`.
- **Why:** CLAUDE.md and `.gitignore` already use `screenshots/`. The mixed spelling would be two different folders on case-sensitive systems (GitHub, Linux, Vercel), though one folder on macOS.

### 2026-11-21: reopening applies the stage gates
- **File:** `spec/02-stages-and-rules.md`, Stage gates
- **Change:** added a rule that reopening a Won or Lost opportunity into an open stage applies that stage's gates.
- **Why:** found in the self-review. "Moving to an earlier stage is always allowed" treated Lost as earlier than every open stage, so an opportunity lost from New could be reopened straight into Proposal without a deal value or dates, which contradicts "can only enter a stage once its gate fields are filled in".
