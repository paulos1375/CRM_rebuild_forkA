# Design brief

A short brief for the look and feel. The build follows it.

## Character

Functional and dense, like a standard business application. The structure of HubSpot (a list with filters, a board, record pages with a timeline) is the layout reference. The screenshots in `spec/references/` are layout references only.

- Do not copy HubSpot's logo, colours, icons, wording or illustrations.
- No custom brand identity. No decorative imagery.

## Components

shadcn/ui with Tailwind. The default look is the shadcn black-and-white theme, called Mono. The interface is a light theme only: there is no dark theme.

## Appearance

The user can choose how the app looks in Settings, under Appearance. The choice is one setting for the whole application, saved in the database, so everybody who opens the application sees the same look, on every device and at every address, and nobody has to choose it again. The application has no login, so it is not a setting of a person. The browser keeps a copy, so the page does not flash the default look while it loads.

- **Theme:** Mono (default), Mono Contrast (white working area, black header with white text), Slate, Ocean, Teal, Forest, Sunset and Plum. A theme sets the neutral colours, one accent colour and the header. All are light.
- **Options that work with every theme:** corners (square, standard, round), density (compact, standard, comfortable), page background (plain white, or a light tint behind white cards), table style (plain, striped rows) and font (Geist, Inter, or a serif for headings only).
- **Style touches** that every theme has: the active item in the header navigation is marked with the accent, a short accent line under the page title, a soft shadow on cards, an accent bar on top of each board column, and hover and focus states in the accent colour.
- **Colour for status does not change.** Overdue, No next action, Won and Lost look the same in every theme and still carry text or an icon. A theme's accent is never used to show status.
- Every theme keeps text, buttons and links at the contrast the accessibility guidelines ask for (4.5 to 1 for text), checked by a test.
- The preview in Settings shows each theme and updates the page at once.

## Colour has meaning

Colour is used for status and nothing else, apart from the neutral defaults and the accent colour of the chosen theme (see Appearance). The default theme, Mono, has no accent colour.

| Meaning | Where it appears |
|---|---|
| Overdue | The due date of an overdue next action, in lists and on cards |
| No next action | The warning icon and its label |
| Won | The Won stage label and column |
| Lost | The Lost stage label and column |

Each meaning uses one colour consistently. Status is never conveyed by colour alone: it also has text or an icon.

The one exception is company logos, which keep their own colours. They are content, not status.

## Company logos

- A logo is a small square with rounded corners and a thin neutral border: 24 pixels in lists, cards, dialogs and search results, 40 pixels in a record page header.
- The logo sits to the left of the company name and is decorative for assistive technology, because the name is always next to it.
- The fallback is a neutral grey square with the first letter of the company name. It never uses a status colour.
- The credit link sits in a quiet footer in the neutral text colour.

## Icons

Each next-action type has its own icon, used in lists, on board cards and on the opportunity page. The set of icons is decided when the provisional list of types is refined. Until then, each type in the current list has one distinct icon.

## Layout

- Lists show as dense tables with sortable column headers and a filter bar above.
- The board scrolls horizontally when columns do not fit.
- Record pages show fields and linked records at the top and the timeline below.
- The page works on a laptop screen. A phone layout is not required.

## Accessibility

Follow the web-design-guidelines skill for labels, keyboard use, focus and contrast.
