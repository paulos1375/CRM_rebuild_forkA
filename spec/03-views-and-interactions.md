# Views and interactions

## Navigation and header

- Main areas: Opportunities, Companies, Contacts, Employees, Projects, Processes, My tasks, Settings (propositions, skills and technologies, and Appearance). Processes, My tasks and the employee and skill lists are described in `08`, `09` and `10`.
- The header holds the global search and the current-user switcher. The link of the page the user is on is marked, with the accent colour of the chosen theme.
- Settings has an Appearance section where the user picks a theme and the display options, with a preview of each theme. The choice applies at once and is saved for everybody who uses the application. What the themes and options are is in `05`, under Appearance.
- Opportunities opens on the list view with the filter "My opportunities" active.

## Opportunity list view (default)

A table with sortable columns:

Name, Company, Stage, Next action, Deal value, Expected close date, Priority, Owner, Last activity.

- **Next action** shows the type icon, the type name and the due date. An overdue date uses the overdue colour. A missing next action on an open opportunity shows a warning icon and the words "No next action". A closed opportunity without a next action shows nothing.
- **Last activity** is the date of the newest timeline entry on the record.
- Filters: owner, stage, priority, company relationship (Prospect or Customer), needs attention. "My opportunities" is a shortcut for owner equals the current user.
- Lists show 25 rows per page, with paging.
- **Default order:** open opportunities by expected close date, earliest first. Those without an expected close date come after, ordered by company name from A to Z. Ties are ordered by company name, then opportunity name. Won and Lost opportunities are ordered by closed date, most recent first. Any column can be sorted by clicking its header, for example the next action's due date.

## Opportunity board view

A second view, switched from the list. One column per stage, in stage order.

- **Column header:** stage name, number of opportunities, total deal value. Opportunities with no deal value are counted but add nothing to the total, and the header says so, for example "3 opportunities, €120k, 2 without value".
- **Won and Lost columns** show only opportunities closed in the current calendar quarter.
- **Card:** opportunity name, company name, deal value when set, owner initials, and the next action as the type icon plus the due date. An overdue date uses the overdue colour. A missing next action shows the warning icon on open opportunities only. Won and Lost cards show the next action when there is one and never the warning.
- The same filters as the list apply, with "My opportunities" active by default.
- **Dragging** a card to another column is a stage change. The stage gate rules apply and the missing-fields dialog appears when needed. Dropping on the same column does nothing.
- **Order within a column** follows the default order of the list.
- The weighted value is not shown.

## Opportunity page

Shows all fields, the linked contacts with their roles, the next action with a complete button, a Processes card, a Project card once it is won, and the timeline. The Processes card is described in `08` and `10`, the Project card in `11`. Fields can be edited in place. A linked contact who now belongs to a different company than the opportunity shows a note such as "now at Acme".

## Company page

Shows its fields, its contacts, its opportunities, the processes of those opportunities, and its timeline. Contacts and opportunities can be created from here.

## Contact page

Shows its fields, its company, the opportunities it is linked to with its role on each, and its timeline.

## Company and contact lists

- Companies: Name, Relationship, Country, Owner, Number of open opportunities, Last activity.
- Contacts: Name, Email, Phone, Company, Owner, Last activity.
- Both have sortable columns, an owner filter, and a company relationship filter on companies.

## Search

One global search box. It matches names of companies, contacts and opportunities, and shows results grouped by type. Archived records are not included.

## Creating records

- Every list has an add button that opens a form with the required fields first.
- **Inline creation:** while creating an opportunity, the company field offers "Create new company" with only the name. While linking a contact to an opportunity, a new contact can be created with only first and last name, and it joins the opportunity's company.
- The duplicate warnings in `04-data-handling.md` apply everywhere a record is created.

## Timeline

Shown on every opportunity, company and contact page, newest first.

- **Entries:** notes, completed next actions with their outcome note, and system entries (created, stage change, owner change, value change, next action change, reopened, relationship promoted, company change, archived and restored), and the process entries listed in `01`.
- A user can add a note to any record at any time.
- Opportunity timelines also separate upcoming from past: the open next action appears as an upcoming entry.
- Company and contact timelines show their own entries only.

## User switcher

Selecting another user changes the current user for new records, filters and authorship of notes. It changes nothing else and requires no password. On a first visit the first user in the seeded list is selected, and the choice is remembered in the browser afterwards.

## Remembered lists

A list opens the way it was left. For every list the view and the filters are in the address (`?view=board&owner=all`), and the application also keeps the last one in the browser, separately for each user selected in the switcher.

- **Which lists:** Opportunities (list or board, filters, sort), Companies, Contacts, Projects, Processes and My tasks. Their filters, tabs and sort are kept. The page number is not: a list always opens on its first page.
- **When it applies:** when the list is opened from the header, from the logo, or from the "Back to" link of a record page. A bare address (`/opportunities`) always means the defaults of this document, so a typed or shared address, and every control that returns to the defaults ("Clear filters", switching back to the list view), behave as before.
- **Defaults stay the defaults:** with nothing remembered, "My opportunities" is active and the opportunity list is shown. Choosing the default again is remembered like any other choice.
- **Where:** a cookie in the browser, like the appearance. It is not shared between browsers and holds no personal data. A damaged or edited value is ignored and the defaults apply.

## Company logos

A company shows its logo next to its name wherever the name appears as a company, so a record is recognised at a glance. How the logo is found is in `04-data-handling.md`, how it looks in `05-design-brief.md`.

- **Lists and board:** the company list, the company column of the opportunity list and of the contact list, and the company line of every board card.
- **Record pages:** the header of the company page, the header of the opportunity page, and the company shown on the contact page.
- **Dialogs and forms:** wherever a company is chosen, named or suggested: the company field when creating an opportunity or a contact, the company field when moving a record to another company, and the matches shown while typing a company name.
- **Search:** company results, and the company line of opportunity and contact results.
- A company without a logo shows the neutral fallback, so names stay aligned.

## Empty states

Each list, the board and each timeline shows a short message and one clear action when empty, such as "No opportunities yet. Create one."
