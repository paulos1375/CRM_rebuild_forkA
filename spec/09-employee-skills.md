# Employee skills

Status: AGREED, 2026-12-08, with all assumptions reviewed. Not part of version 1.0 and not yet built. It belongs to the scheduling part of `08-processes.md`: skills decide which employees can be picked for a role need.
Like the rest of the spec, this describes behaviour only.

## Purpose

Employees have skills and technologies, each with a level. When a project needs a skill or a technology, only employees who have it are offered. This is data maintained in the tool, not a process: there is no sequence, waiting or approval. It is deliberately simple: no CVs, no history of past assignments, no certifications, no approval of levels.

## Idea in one picture

```mermaid
flowchart LR
  S["Skills and technologies list<br/>(Settings)"] --> E["Employee levels<br/>item + level 1 to 4"]
  S --> N["Role need<br/>required skills (all)<br/>or technologies (any one)"]
  E --> P{"Pick list for a role need"}
  N --> P
  P --> O["Only employees with every required skill<br/>and one required technology"]
```

## Terms

| Term | Meaning |
|---|---|
| Skill | A broad area an employee can be good at, such as Architecture or Testing |
| Technology | A tool or stack an employee works with, such as Azure, AWS or Mendix |
| Item | Skill or technology. Both live in one list, are rated the same way, and differ only in how a role need matches them |
| Level | How good an employee is at a skill: 0 none, 1 novice, 2 intermediate, 3 advanced, 4 expert |
| Required item | A skill or technology a role need asks for, with a minimum level |

## Rules

1. **Default is no skill.** An employee has level 0 in every skill until it is set. Level 0 is not stored: setting a skill to 0 removes it from the employee.
2. **Setting levels.** Any user can add a skill to an employee, change its level, or remove it. An employee has each skill at most once. Changes are not logged on a timeline.
3. **Skills list.** Any user can add, rename and deactivate skills in Settings, like propositions. Names are unique ignoring case and spaces, and at most 200 characters. A deactivated skill stays on the employees and role needs that have it and cannot be added anywhere new.
4. **Required items.** A role need can list required skills and required technologies. Each has a minimum level from 1 to 4, which is 1 by default, meaning that the employee has it at all.
5. **Pick list.** The pick list of a role need offers only active employees who meet both of these: every required skill at or above its minimum level, and, when technologies are required, at least one of them at or above its minimum level. A request for "Azure or AWS" is one role need with two required technologies. Each offered employee shows their level for each required item, next to the booked FTE of `08`. Employees are ordered by the sum of their levels in the required skills plus their highest level among the required technologies, then by name.
6. **Nobody qualifies.** When no employee qualifies, the list says "No employee has the required skills and technologies" and offers to edit the role need.
7. **After the pick.** When a required item or minimum level is changed, or an employee's level drops, an already picked employee who no longer qualifies shows the warning "No longer meets the requirements" on the role need. It never blocks and the pick is not removed.

## Provisional lists

Broad areas, not programming languages, because with AI-driven development the language matters less than the way of working. Refine with the people who do the work. Starting values, maintained in Settings.

**Skills:** Business analysis, Digital transformation, Software development, AI-driven development, Architecture, Testing, Cloud and infrastructure, Security, Project management, UX design

**Technologies:** Azure (including the .NET stack and other Azure services), AWS, Google Cloud Platform, OutSystems, Mendix. There are no frontend skills yet; the list is known to be too simple

## Data

**Item** (a skill or a technology)

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| name | Name | text | Always | | At most 200 characters. Unique ignoring case and spaces, across both kinds |
| kind | Kind | choice | Always | skill | skill or technology. Fixed after creation, because requirements depend on it |
| active | Active | yes or no | System | yes | |

**Employee level**

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| employee | Employee | employee | Always | | |
| item | Item | item | Always | | An active item when added. Once per employee |
| level | Level | choice | Always | | 1 to 4, see below. 0 is the absence of a record |

**Required item** (on a role need)

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| role_need | Role need | role need | Always | | |
| item | Item | item | Always | | An active item when added. Once per role need |
| minimum_level | Minimum level | choice | Always | 1 | 1 to 4 |

### skill level

0 None (no record), 1 Novice, 2 Intermediate, 3 Advanced, 4 Expert

## Views

- **Settings.** A Skills and technologies section next to the propositions: two groups, each a list with name, number of employees who have it, and active or not. Add, rename, deactivate and reactivate.
- **Employee page.** The employee's skills and technologies as two tables, each with item and level. The level is set in place with a control for 0 to 4, where 0 removes the skill. Adding picks from the active items that the employee does not have yet. Items show in order of level, highest first.
- **Employees.** A main area of its own in the menu, next to Contacts, giving an overview of the employees and their skills. Each employee shows all their skills and technologies with their levels, highest first, and whether they are active. A filter on item, with an optional minimum level. A user adds an employee there, which opens the employee page to add skills, and can open any employee's page from the list.
- **Role need line** (on the project page and in Scheduling on the process). Shows its required items as small labels such as "Architecture 3+" and "Azure 2+ or AWS 2+". Adding and removing them happens in the same place as the FTE share. They are what names the need, there is no separate role title.
- **Pick list.** As in rule 5, with the level of each required item beside the booked FTE.

## Out of scope

CVs and documents, history of past assignments, certifications and expiry, approval or review of levels, skill categories and groups, endorsements by colleagues, proposing skills from text, and matching on the level of every item in the list instead of required items only, and combinations of required technologies other than "any one of".

## Assumptions to review

1. Level 4 is called Expert. You gave levels 0 to 4 and named novice, intermediate and advanced, so the top level name is mine. **Agreed 8 Dec 2026.**
2. Having a skill means level 1 or higher, and that is the default minimum for a required skill. You only asked for "has the skill", the minimum level is an addition that costs little and can be dropped. **Agreed 8 Dec 2026.**
3. An employee must have every required skill, but only one of the required technologies. This follows the example of an architect with Azure or AWS. There is no way to require two technologies at once, and no "any one of" for skills. **Agreed 8 Dec 2026.**
4. The pick list is ordered by the sum of the levels in the required skills. A sum favours people strong in one skill over people moderate in all. The alternative is the lowest of the levels. **Agreed 8 Dec 2026.**
5. Changes to skills are not logged. Employees have no timeline, and you asked for no history. **Agreed 8 Dec 2026.**
6. A skill can be deactivated and reactivated but not deleted, like propositions. The list above comes from you, except that I split infrastructure and security into two skills, because a role need can then ask for either one without the other. **Agreed 8 Dec 2026.**
7. There are no separate delivery roles, as agreed: a role need names what it needs by required skills, so skills do the work of roles. A role need must have at least one required skill, which is what names it. **Agreed 8 Dec 2026.**
8. Without delivery roles, a project manager has to be a skill, so I added Project management. UX design was added at your request. **Agreed 8 Dec 2026.**
9. Development is split in three, as agreed: Software development is the general skill of building software, the technologies (Azure, Mendix and so on) say what someone builds with, and AI-driven development says how experienced someone is in working that way. A developer need can combine them, for example "Software development 2+, AI-driven development 3+, Azure or AWS". None of them implies another, so an employee's AI-driven development level is set separately. **Agreed 8 Dec 2026.**
10. Skills and technologies are one list with a kind, not two lists, so levels are set in one place and one screen shows both. The kind is fixed once created. **Agreed 8 Dec 2026.**
11. The starting technologies are Azure, AWS, Google Cloud Platform, OutSystems and Mendix, as you named them. Azure stands for the whole .NET stack and the other Azure services, so there is no separate .NET or Java. Frontend skills are missing. The list is deliberately too simple and can be extended in Settings. **Agreed 8 Dec 2026.**
