# Employee pictures and the team of a project

Status: AGREED, 2026-12-11, with all assumptions reviewed. Not part of version 1.0 and not yet built. It builds on `09-employee-skills.md` (the employee page and the Employees area) and `11-projects.md` (role needs and the project page).
Like the rest of the spec, this describes behaviour only. Technical choices live in `CLAUDE.md` and `docs/`.

## Purpose

Employees are people, and a name in a list is easy to skim past. A round picture next to the name makes the Employees area and the project pages quicker to read, and a project shows who is scheduled on it as a team of faces: Paul and Frank on a project appear as two round pictures next to each other.

```mermaid
flowchart LR
  U["Employee page<br/>Upload picture"] --> S["Stored privately<br/>one picture per employee"]
  S --> T["Round thumbnail<br/>everywhere the employee is named"]
  R["Role needs of a project<br/>with an employee picked"] --> M["Team of the project<br/>each employee once"]
  T --> M
  M --> P["Project page header<br/>Projects list<br/>Project card"]
```

## Terms

| Term | Meaning |
|---|---|
| Picture | The photo of one employee, uploaded by a user |
| Thumbnail | The picture shown as a circle. The middle of the picture is used, so a portrait fills the circle |
| Initials circle | What shows instead of a thumbnail when an employee has no picture: a neutral circle with the employee's initials |
| Team | The employees picked on the role needs of one project, each employee once, however many roles they fill |
| Team strip | The team shown as a row of thumbnails next to each other |

## Rules

1. **One picture per employee.** An employee has no picture or one. A user sets it on the employee page with **Upload picture**, replaces it with **Replace picture**, and takes it away with **Remove picture**. Any user can do this for any employee, active or not. Changes are not logged on a timeline, like changes of skill levels.
2. **What is accepted.** A JPEG, PNG or WebP file of at most 2 MB. The kind is decided by what the file contains, not by its name. Anything else is refused with a message that names the limit and the kinds, and nothing changes. SVG and animated pictures are not accepted.
3. **Shown as a circle.** A picture is always shown as a circle, in a few sizes. It is never stretched. There is no cropping tool: the middle of the picture is used.
4. **No picture, no gap.** An employee without a picture shows the initials circle: the first letter of the first and of the last word of the name (one letter for a single word), in capitals, on a neutral grey circle. Colour is not used for decoration, see `05`.
5. **Where a thumbnail shows.** Wherever an employee is named as a person: the Employees list and the employee page (large, with the picture actions), the picked employee on every role need line (project page and Scheduling panel, which are the same data), and the pick list of a role need. The name always stays next to the thumbnail in these places.
6. **The team of a project.** The team is the distinct employees picked on the role needs of the project, in the order of the first role need they fill. An employee who fills three roles appears once. A role need without an employee adds nobody. An inactive employee who is still picked stays in the team, marked inactive on hover.
7. **The team strip.** The team is shown as a row of round thumbnails next to each other, with a small gap and no overlap. Each thumbnail shows the name of the employee on hover and on keyboard focus, has the name as its text for screen readers, and opens the employee page. A team of more than 8 shows the first 8 and a last circle "+3" for the rest, which opens the roles list. A project with nobody picked shows no strip.
8. **Where the team strip shows.**
   - **Project page:** in the header next to the lead, in the larger size.
   - **Projects list:** in the Staffing column, small, next to the roles filled count.
   - **Project card on the opportunity page:** small, below the roles filled count.
9. **Privacy.** A picture is personal data of a real person. It is shown only inside the application, behind the same sign-in as everything else, and is never sent to another service. Removing a picture deletes the file itself, and so does replacing it.
10. **When the picture is not available.** If a stored picture cannot be read, the initials circle shows and the page works as without one.

## Data

**Employee** gets one more field, on top of the fields in `08`.

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| picture | Picture | image | No | none | JPEG, PNG or WebP, at most 2 MB. At most one per employee |

## Views

- **Employee page.** A large thumbnail at the top, with **Upload picture** (or **Replace picture** and **Remove picture** when there is one). Choosing a file saves it at once, and a refused file shows its message next to the button.
- **Employees.** The thumbnail or initials circle before each name.
- **Project page.** The team strip in the header. On each role need line, the thumbnail before the picked employee's name.
- **Projects.** The small team strip in the Staffing column.
- **Opportunity page.** The small team strip on the Project card.
- **Process page, Scheduling.** The same role need lines as the project page, so with thumbnails. No separate strip.
- **Pick list.** A thumbnail before each name.

## Out of scope

A cropping or zoom tool, taking a photo with the camera, pictures for users (the sellers), contacts and companies, a history of old pictures, importing pictures in bulk or from another system (Teams, Gravatar, a directory), overlapping stacks of pictures, and a larger view of a picture.

## Assumptions to review

1. Pictures are for employees only. Users (sellers) keep their initials in the header and on the cards. **Agreed 11 Dec 2026.**
2. Any user can change any employee's picture, like skills. There is no owner of a picture and no approval. **Agreed 11 Dec 2026.**
3. The middle of the picture is used and there is no cropping tool. A picture that is much wider than tall can cut off a face; the answer is to upload another one. **Agreed 11 Dec 2026.**
4. The team strip also shows in the Projects list and on the Project card, not only on the project page. You asked for it "in the project", the other two places are my addition and cost little. **Agreed 11 Dec 2026.**
5. A team of more than 8 shows 8 thumbnails and a "+N" circle. **Agreed 11 Dec 2026.**
6. The limit is 2 MB and three kinds of file. Phones produce larger photos, so a user may have to choose a smaller one; making the application shrink large photos itself is possible later. **Agreed 11 Dec 2026.**
7. Picture changes are not logged on a timeline, like skill levels. **Agreed 11 Dec 2026.**
