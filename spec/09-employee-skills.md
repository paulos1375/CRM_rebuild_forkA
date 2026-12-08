# Employee skills

Status: DRAFT, 2026-12-08. Not part of version 1.0 and not yet agreed. It belongs to the scheduling part of `08-processes.md`: skills decide which employees can be picked for a role need.
Like the rest of the spec, this describes behaviour only.

## Purpose

Employees have skills, each with a level. When a project needs a skill, only employees who have it are offered. This is data maintained in the tool, not a process: there is no sequence, waiting or approval. It is deliberately simple: no CVs, no history of past assignments, no certifications, no approval of levels.

## Idea in one picture

```mermaid
flowchart LR
  S["Skills list<br/>(Settings)"] --> E["Employee skills<br/>skill + level 1 to 4"]
  S --> N["Role need<br/>required skills + minimum level"]
  E --> P{"Pick list for a role need"}
  N --> P
  P --> O["Only employees with the delivery role<br/>and every required skill"]
```

## Terms

| Term | Meaning |
|---|---|
| Skill | A broad area an employee can be good at, such as Architecture or Testing. Chosen from a maintained list |
| Level | How good an employee is at a skill: 0 none, 1 novice, 2 intermediate, 3 advanced, 4 expert |
| Required skill | A skill a role need asks for, with a minimum level |

## Rules

1. **Default is no skill.** An employee has level 0 in every skill until it is set. Level 0 is not stored: setting a skill to 0 removes it from the employee.
2. **Setting levels.** Any user can add a skill to an employee, change its level, or remove it. An employee has each skill at most once. Changes are not logged on a timeline.
3. **Skills list.** Any user can add, rename and deactivate skills in Settings, like propositions. Names are unique ignoring case and spaces, and at most 200 characters. A deactivated skill stays on the employees and role needs that have it and cannot be added anywhere new.
4. **Required skills.** A role need can list any number of required skills. Each has a minimum level from 1 to 4, which is 1 by default, meaning that the employee has the skill at all.
5. **Pick list.** The pick list of a role need offers only active employees who have the delivery role and have every required skill at or above its minimum level. Each offered employee shows their level for each required skill, next to the booked FTE of `08`. Employees are ordered by the sum of their levels in the required skills, highest first, then by name.
6. **Nobody qualifies.** When no employee qualifies, the list says "No employee has all the required skills" and offers to edit the role need.
7. **After the pick.** When a required skill or minimum level is changed, or an employee's level drops, an already picked employee who no longer qualifies shows the warning "No longer meets the required skills" on the role need. It never blocks and the pick is not removed.

## Provisional skills list

Broad areas, not programming languages, because with AI-driven development the language matters less than the way of working. Refine with the people who do the work. Starting values, maintained in Settings.

Business analysis, Digital transformation, AI-driven development, Architecture, Testing, Cloud and infrastructure, Security

## Data

**Skill**

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| name | Name | text | Always | | At most 200 characters. Unique ignoring case and spaces |
| active | Active | yes or no | System | yes | |

**Employee skill**

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| employee | Employee | employee | Always | | |
| skill | Skill | skill | Always | | An active skill when added. Once per employee |
| level | Level | choice | Always | | 1 to 4, see below. 0 is the absence of a record |

**Required skill** (on a role need)

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| role_need | Role need | role need | Always | | |
| skill | Skill | skill | Always | | An active skill when added. Once per role need |
| minimum_level | Minimum level | choice | Always | 1 | 1 to 4 |

### skill level

0 None (no record), 1 Novice, 2 Intermediate, 3 Advanced, 4 Expert

## Views

- **Settings.** A Skills section next to the propositions: a list with name, number of employees who have it, and active or not. Add, rename, deactivate and reactivate.
- **Employee page.** The skills of the employee as a table: skill and level. The level is set in place with a control for 0 to 4, where 0 removes the skill. Adding a skill picks from the active skills that the employee does not have yet. Skills show in order of level, highest first.
- **Employee list.** Shows each employee's three highest skills. A filter on skill, with an optional minimum level.
- **Role need line** (on the process, in Scheduling). Shows its required skills as small labels such as "Java 2+". Adding and removing them happens in the same place as the delivery role and the FTE share.
- **Pick list.** As in rule 5, with the level of each required skill beside the booked FTE.

## Out of scope

CVs and documents, history of past assignments, certifications and expiry, approval or review of levels, skill categories and groups, endorsements by colleagues, proposing skills from text, and matching on the level of every skill in the list instead of required skills only.

## Assumptions to review

1. Level 4 is called Expert. You gave levels 0 to 4 and named novice, intermediate and advanced, so the top level name is mine.
2. Having a skill means level 1 or higher, and that is the default minimum for a required skill. You only asked for "has the skill", the minimum level is an addition that costs little and can be dropped.
3. An employee must have every required skill, not just one of them.
4. The pick list is ordered by the sum of the levels in the required skills. A sum favours people strong in one skill over people moderate in all. The alternative is the lowest of the levels.
5. Changes to skills are not logged. Employees have no timeline, and you asked for no history.
6. A skill can be deactivated and reactivated but not deleted, like propositions. The list above comes from you, except that I split infrastructure and security into two skills, because a role need can then ask for either one without the other.
7. Skills are separate from delivery roles: a delivery role is the kind of work (developer, architect), a skill is a competence (Architecture, Security). An employee has one or more of the first and any number of the second.
8. The skills list and the delivery roles overlap: Architecture is both a skill and the delivery role architect, and Testing both a skill and the role tester. They answer different questions (what the project needs staffed, and what an employee can do), but it could be simpler to drop the delivery roles and let a role need name skills only.
