# Data handling and quality rules

## Archiving

There is no delete in version 1. Records are archived.

- An archived record disappears from lists, the board and search. It is restored from an "Archived" view in each area.
- A company with open opportunities cannot be archived until they are closed or archived.
- An archived contact stays visible, marked as archived, on the opportunities where it has a role. History stays readable.
- Archiving an opportunity keeps its timeline and its stage.
- Archiving a company leaves its contacts and its closed opportunities active. They show the company as archived.
- Won and Lost opportunities are normal records and are never removed by archiving something else.

## Duplicate warnings

A warning never blocks saving. It names the existing record and lets the user continue.

- A company with the same name as an existing company, ignoring case and surrounding spaces
- A contact with the same email as an existing contact, ignoring case

While typing a company name, existing matches are suggested before a new one is created.

## Concurrent edits

Last save wins. There is no locking and no merge screen. Tracked changes are logged on the timeline, so overwrites remain visible afterwards.

## Validation

- Email must look like an email address when filled in. Phone has no format check.
- Deal value is a number of 0 or more, in euros.
- Win percentage is a whole number from 0 to 100.
- Expected close date may be any date. A past date shows a small warning.
- Estimated project end date is not before the start date.
- Required names are trimmed and at most 200 characters.
- Notes are plain text.

## Formats

- All amounts are in euros. There is one fixed currency, with no currency field and no conversion.
- Amounts are written in full with a thousands separator, for example €120,000, on records and in lists. The compact form, for example €120k, is used only in board column headers.
- Dates are calendar dates without a time of day, shown in an unambiguous form such as 20 Nov 2026. "Today" means today in the Europe/Amsterdam time zone.
- The interface is in English only. All interface text is kept in one place so a translation can be added later.

## Scale

- Designed for up to about 1,000 records in total, with lists paginated at 25 rows per page.
- Imports, bulk edits and reporting at scale are out of scope.

## Timeline integrity

- System entries and completed next actions cannot be edited or deleted.
- A note can be edited or deleted by its author.
