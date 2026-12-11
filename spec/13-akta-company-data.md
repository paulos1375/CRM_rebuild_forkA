# AKTA profile: company information from akta.pro

Status: AGREED, 2026-12-11. Not part of version 1.0 and not yet built. The field lists were checked against the example response in akta.pro's documentation; the one check against a real response comes at the end of the build.
Like the rest of the spec, this describes behaviour only. Technical choices live in `CLAUDE.md` and `docs/`.

## Purpose

Sellers want to know what a client is without searching the web: what it does, how big it is, where it is, how it makes money, and what its strengths and risks are. akta.pro is a data service (by Wokelo AI) that returns this as structured data for one company per request.

A person asks for it with one button, **AKTA Profile**, on the company page, or with **Create and get AKTA profile** in the form that adds a company. It is a one-time request that costs credits, so it is never automatic and never repeated. The answer is kept in six separate records, one per kind of information, and a few values are copied into the company's own fields, only into empty ones.

```mermaid
flowchart LR
  N["Add company form<br/>Create and get AKTA profile"] -->|"saves the company first"| B
  B["Company page<br/>button AKTA Profile"] --> L["Free lookup<br/>by domain, or by name<br/>when there is no website"]
  L --> D["Confirm the match<br/>about 9.5 credits"]
  D --> F["Ask akta.pro<br/>6 sections, by its id"]
  F --> R["Six Akta records<br/>firmographic, business model,<br/>assessment, industry, location,<br/>technology"]
  R -->|"only into empty fields"| C["Company<br/>size, website, industry,<br/>country, city"]
  R --> V["AKTA profile card<br/>on the company page"]
  F -->|"new industries"| I["Industry list"]
```

## Terms

| Term | Meaning |
|---|---|
| akta.pro | The external data service. Its answer is machine-collected from public sources and can be wrong or out of date |
| Section | One kind of information akta.pro returns. Six are used: firmographic, business model, company assessment, industry, location and technology |
| Credit | akta.pro's unit of payment. Each section costs credits per request (see Cost) |
| AKTA profile | The six Akta records of one company, shown together on the company page |
| Credit limit | The most akta.pro credits the application will spend in one calendar month. See rule 17 |
| Industry list | The list of industries a company can be given. It takes over akta.pro's industries as they are met, and also holds industries typed by people |

## Rules

1. **What is asked.** One request per company asks for exactly six sections: firmographic, business model, company assessment, industry, location and technology. Looking a company or an industry up by name in akta.pro's search is free.
2. **Only by button.** There are two buttons, and they are the only way to ask. Nothing is fetched when a company is created, edited or opened, and nothing is fetched in the background.
   - **AKTA Profile** on the company page, for a company that has no AKTA profile and is not archived.
   - **Create and get AKTA profile** in the Add company form, next to the normal Create button. It saves the company exactly as Create does (same required fields, duplicate warnings and defaults), and then starts the same steps as the page button for the new company. It is not offered in the inline "Create new company" of the opportunity form, which only takes a name. Values typed in the form count as filled, so a fetch never overwrites them (rule 8).
3. **Look first, then confirm.** The button opens a dialog. Opening it runs the free lookup of rule 4 and shows what akta.pro found. The dialog then says the request uses about 9.5 credits of the akta.pro account, shows how many credits of the monthly limit are used, for example "45 of 95 credits used this month", and asks "Is this the company?". Nothing that costs credits is sent before the user confirms the match. When the user cancels after Create and get AKTA profile, the company stays created without a profile and the company page shows the **AKTA Profile** button, so no credits are spent and nothing is lost.
4. **Finding the company at akta.pro, free.** The lookup uses akta.pro's company search, which costs no credits. A domain finds the right company far more reliably than a name, because names are shared: a search for "Canvas" returns many unrelated companies.
   - **With a website,** the search uses its domain: the website without the protocol, `www.` and any path. Subdomains are kept. The dialog shows the match with its name, website, product category and status. akta.pro's search is fuzzy and answers a domain with many similar companies (canva.com also finds companies called Canvas and CAVA). Only the companies whose website has exactly that domain are shown. If more than one has it, they are shown as candidates, as below. If none has it, the closest results are shown and the dialog says the website was not found exactly, so the user can pick one or answer "None of these".
   - **Without a website,** the dialog says that a website gives a reliable match and offers a field to add it. The website is saved on the company like any edit of that field, and the lookup then runs on its domain. The user can instead search by name: up to ten candidates with name, website, product category and status, and the user picks one or "None of these".
   - **The paid request uses akta.pro's own id** of the company that was confirmed, not the domain or the name, so it cannot resolve to a different company than the one shown.
   - When akta.pro has no such company, the dialog says "akta.pro has no information on this company" and nothing is stored. akta.pro's request to add a missing company is not used, because it is not available on the plans considered.
   - akta.pro limits company searches to 100 a day on the pay-as-you-go plan (1,500 on Starter). When the limit is reached the dialog says so and nothing is sent. Searches are not counted in the credit limit of rule 17, because they cost no credits.
5. **One profile, never refreshed.** A fetch stores the profile once. There is no refresh and no second fetch for a company that has a profile, because every request costs credits. The profile shows the date it was fetched so its age is clear. The button is gone once a profile exists. The only way to get another is to remove the profile first (rule 16).
6. **Storing.** A fetch stores one record per section for the company. Each record keeps akta.pro's id of the company and the date and time of the fetch. A company has at most one record of each kind.
7. **Showing.** The company page has an **AKTA profile** card below the company's own fields with six blocks: Firmographic, Business model, Company assessment, Industry, Location and Technology.
   - The card says where the data comes from and when it was fetched, for example "From akta.pro, fetched 10 Dec 2026. Collected automatically from public sources; it can be wrong." The sources that akta.pro gives for items are shown as links that open in a new tab.
   - Lists show their first three items with "Show all".
   - The card is read-only. To correct a value that was copied, edit the company field. The Akta records are never edited by hand.
   - A block that akta.pro returned empty says "Not available".
8. **Copying into the company.** After a fetch, five values may be copied into the company's own fields, and only when that field is empty. A value a person typed is never overwritten.

   | Akta value | Company field | Rule |
   |---|---|---|
   | firmographic headcount range | size | Converted to one of the five sizes below, using the upper end of the range |
   | firmographic website | website | Only when the company has none, which can happen after picking a candidate by name |
   | industry, the one marked primary | industry | The Industry list entry with that code (rule 9) |
   | location, headquarters city | city | As returned |
   | location, headquarters country | country | akta.pro gives a three-letter ISO code such as `AUS`. It is converted to the English country name of akta.pro's list, without a trailing "(the)", for example Australia |

   | Upper end of the Akta range | Company size |
   |---|---|
   | 10 or less | 1_10 |
   | 11 to 50 | 11_50 |
   | 51 to 200 | 51_200 |
   | 201 to 1000 | 201_1000 |
   | above 1000, or open-ended such as 10001+ | 1000_plus |

   A value that is missing or cannot be read copies nothing, and an unknown country code copies nothing.
9. **The Industry list.** Decided 2026-12-10: it grows by use and is not pre-filled. akta.pro classifies a company with industries that have a code and a long, specific label. akta.pro publishes no complete list of them, only a free search, so the Industry list grows as profiles are fetched.
   - Every industry that a fetch returns, primary or not, is added to the Industry list once, by its code, with its label. It is never changed or removed by a later fetch.
   - A company's **industry** field is a choice from the Industry list, with a search box, instead of free text. Typing a new industry that is not in the list adds it as an industry of our own, without a code, like creating a company inline. Everybody can pick every industry.
   - Industries already typed on companies when this is built become entries of the list without a code.
   - Labels can be long. Lists and cards show them cut off with the full label on hover, and sorting and filtering use the label.
10. **When it fails.**
    - Without an akta.pro key on the server the feature is off: no button and no second save button, in the same way that company logos fall back to a letter.
    - When akta.pro answers with a temporary error (rate limit or server error) the server retries up to three times with growing pauses, then gives up. The dialog says "The AKTA profile could not be fetched" and the button stays, so the user can try again. An invalid key, a missing plan right or a rejected request gives the same message.
    - Nothing is stored for a failed request. A failure never affects the company, its contacts or its opportunities.
11. **Timeline.** A successful fetch writes one entry on the company: "AKTA profile fetched from akta.pro", with the number of credits used and the fields that were filled in, for example "Filled in: size 201_1000, industry, country". The actor is the user who asked. A failed fetch writes nothing.
12. **What leaves the application.** Only the company's website domain, or the company name for a search, goes to akta.pro. Contacts, notes, owners, opportunities, deal values and everything else stay inside. The key is read on the server only and never reaches the browser, a log or the timeline. Because company names and websites are typed by users, they can be real: the feature sends them to a third party, as company logos already do with the domain.
13. **Everyone** can fetch, as everywhere else. There is no role for it.
14. **Archiving** a company keeps its profile. The button is not offered for an archived company. Restoring it shows the profile again.
15. **Seed data.** The six tables of the sections, the request log and the Industry list are emptied by the seed like every other table and get no seed rows, so loading the seed never costs credits. The seed's own industry texts become entries of the Industry list without a code. The companies in the seed can be fetched by hand.
16. **Removing a profile.** The AKTA profile card has a **Remove AKTA profile** action, for a profile of the wrong company or one that is no longer wanted. It asks first and says that getting a profile again uses about 9.5 credits and counts towards the monthly limit. Removing deletes the six records of the company and brings the **AKTA Profile** button back. It does not undo the values that were copied into the company's fields and it does not remove industries from the Industry list. It writes a timeline entry, "AKTA profile removed". It is free and is not offered for an archived company.
17. **Monthly credit limit.** The application keeps its own count of the credits it spends at akta.pro, so that a mistake such as a call in a loop cannot run up a bill.
    - The limit is 95 credits per calendar month in Amsterdam time, which is ten profiles. It can be changed in the configuration.
    - The count adds up the credits of every request akta.pro answered, taken from its answer. A request that is still running counts with its expected 9.5 credits, so several requests started at the same moment cannot pass the limit together.
    - Before a request is sent, the application checks that the count plus 9.5 stays within the limit. When it would not, nothing is sent, and the dialog and both buttons say "The monthly akta.pro limit is reached (95 of 95 credits). It resets on 1 January" with the first day of the next month. Everything else in the application keeps working.
    - Removing a profile does not give credits back, because the count is of what was spent.
    - Together with rule 5 (one profile per company), a repeated call for one company is refused by the application and a repeated call for many companies stops at the limit.

## Cost

Prices of 10 Dec 2026, from akta.pro's documentation, per credit: $0.06 pay as you go, $0.05 on Starter.

| Section | Credits |
|---|---|
| Firmographic | 2 |
| Business model | 2 |
| Company assessment | 2 |
| Industry | 1 |
| Location | 0.5 |
| Technology | 2 |
| **One AKTA profile** | **9.5** |

One profile costs about $0.57 on pay as you go and about $0.48 on Starter. The first two real requests (11 Dec 2026) were answered with 9.0 credits each, half a credit under the sum of the table, so the 9.5 is the safe expected cost: the dialog and the limit check use it, and the count afterwards uses what akta.pro reports. The fifty free credits a month cover five profiles. Looking a company up, by domain or by name, is free. The only cost is people pressing the button, once per company, after a confirmation, and the monthly limit of rule 17 stops it at 95 credits.

## Data

**Akta firmographic** (one per company)

| Key | Label | Type | Notes |
|---|---|---|---|
| company | Company | company | Always. One record per company |
| akta_id | akta.pro id | text | akta.pro's id of the company |
| name, legal_name, website | | text | As akta.pro returns them |
| company_type | Company type | code and label | For example Private, Public |
| founded_year | Founded | number | |
| company_description | Description | text | Long text |
| company_description_short | Short description | text | One or two sentences |
| operating_status | Operating status | code and label | For example operating |
| ownership_category | Ownership | code and label | For example venture growth investor backed |
| headcount_range | Headcount range | text | For example 1001-5000. Source of the size copy in rule 8 |
| fetched_at | Fetched | date and time | System |

**Akta business model** (one per company)

| Key | Label | Type | Notes |
|---|---|---|---|
| company, akta_id, fetched_at | | | As above |
| gtm_type | Customers | code and label | For example B2B and B2C |
| offering_type | Offering | code and label | For example software |
| gtm_motion | Go-to-market | list | Each item: description, type (code and label), sources |
| revenue_model | Revenue model | list | Each item: title, description, type, sources |
| marketing_channels | Marketing channels | list | Each item: title, description, funnel stage, type, sources |
| distribution_channels | Distribution channels | list | Each item: title, description, scope, target buyer, type, sources |
| pricing_details | Pricing | list | Each item: model, billing cadence, description, notes, sources |
| cost_components | Cost components | list of text | |

**Akta company assessment** (one per company)

| Key | Label | Type | Notes |
|---|---|---|---|
| company, akta_id, fetched_at | | | As above |
| market_position | Market position | text | A paragraph |
| strengths | Strengths | list | Each item: headline, details, sources |
| weakness | Weaknesses | list | Each item: headline, details, sources |
| competitive_moat | Competitive moat | list | Each item: type (code and label), details |
| key_risks | Key risks | list | Each item: headline, details, sources |
| key_highlights | Highlights | list | Each item: headline, details, sources |
| customer_concentration | Customer concentration | text and code | Details and a classification such as Low |
| peers | Peers | list | Each item: name, type (code and label), description |

**Akta industry** (one per company)

| Key | Label | Type | Notes |
|---|---|---|---|
| company, akta_id, fetched_at | | | As above |
| industry | Industries | list | Each item: code, label, whether it is the primary one. The source of rule 9 |
| keyword | Keywords | list of text | |
| naics | NAICS | list | Each item: code, label |
| sic | SIC | list | Each item: code, label |
| product_category | Product category | text | |

**Akta location** (one per company)

| Key | Label | Type | Notes |
|---|---|---|---|
| company, akta_id, fetched_at | | | As above |
| hq | Headquarters | city, country code, region | The source of the city and country copy in rule 8 |
| market_served | Market served | yes/no and list | Whether the company serves the whole world (`is_global`) and, when it does not, the regions it serves (`markets`, each with a region and sources) |
| offices | Offices | list | Each item: city, street address, country code, description, type (code and label), sources |

**Industry** (the Industry list)

| Key | Label | Type | Required | Notes |
|---|---|---|---|---|
| code | akta.pro code | text | No | Empty for an industry of our own. Unique when present |
| label | Label | text | Always | 1 to 200 characters, trimmed. Unique ignoring case and spaces |
| created_at | | System | | |

**Akta technology** (one per company)

| Key | Label | Type | Notes |
|---|---|---|---|
| company, akta_id, fetched_at | | | As above |
| is_technology_focussed | Technology company | yes/no | Whether technology is the company's business |
| core_technology | Core technology | text | A paragraph |
| api_detail | API | description, documentation address, has an API, has an MCP server | |
| integration | Integrations | list | Each item: title, description, type (code and label), sources |
| ai_capability | AI capabilities | list | Each item: description, type (code and label), sources |
| ai_maturity | AI maturity | label and text | A label such as Unknown or AI Featured, with a description (akta.pro also gives a scale number, which is kept and not shown) |
| app_detail | Apps | has an app, list of platform and address | |
| feature | Features | list | Each item: title, description, differentiator (code and label), sources |

**Akta request** (a log, one per request akta.pro answered or that is running)

| Key | Label | Type | Notes |
|---|---|---|---|
| company | Company | company | |
| requested_by | Requested by | user | |
| requested_at | When | date and time | System. The calendar month in Amsterdam time decides which month it counts for |
| credits | Credits | number | The credits akta.pro reports for the request. The expected 9.5 while it is running. 0 for a failed one |
| status | Status | choice | running, done, failed |

This log is the only place the monthly count comes from. It is kept when a profile is removed, which is why it is not part of the six records.

**Company** changes in `01-data-dictionary.md`: `industry` is a choice from the Industry list instead of free text. No other field is added. Four more fields can be filled by a fetch (rule 8).

**Timeline entry type** `akta_profile` is added to `01-data-dictionary.md`.

The field lists follow akta.pro's sample response of 10 Dec 2026, which was compared with the example in akta.pro's documentation on 11 Dec 2026. akta.pro's overview page names some assessment fields differently (weaknesses, opportunities, risks, summary), so the first build checks one real response and corrects the lists here, with an entry in `CHANGES.md`. Whatever a section returns that is not listed is kept as returned and not shown until the spec names it. List items keep their structure; they are not flattened into text.

## Configuration

| Name | Purpose |
|---|---|
| `AKTA_API_KEY` | The akta.pro key. Server only, never in a `NEXT_PUBLIC_` variable. Without it the feature is off |
| `AKTA_MONTHLY_CREDIT_LIMIT` | The monthly credit limit of rule 17. Optional; 95 when not set |
| `AKTA_BASE_URL` | For tests only: points the application at a fake akta.pro. Ignored unless it is an address on this machine, like `LOGO_DEV_BASE_URL` |

## Tests

- Unit tests for the pure rules: the domain taken from a website, the headcount range to company size, the country code to name, the "fill only empty fields" copy rule, adding industries to the list once, and reading a response with missing or extra parts.
- A browser test against a fake akta.pro on this machine: both buttons (the page and the Add company form), the confirmation with the credits, the free lookup that shows the match before the paid request, the paid request using akta.pro's id, adding a website in the dialog, candidates for a company without a website, the daily search limit message, "no information", a failure with the button still there, the card with its six blocks, the copied fields, the industry pick list, removing a profile and getting it again, and the monthly limit (the count, the refusal with nothing sent, and several requests at once). The test never uses real credits. One manual check with one real company at the end of the build is the only real call.

## Open questions

1. **The limit.** 95 credits a month is a starting value (ten profiles, and more than the 50 free credits). Change it in the configuration when it turns out too low or too high.
2. **Detail of the industry labels.** akta.pro's labels are very specific ("Managed Application Platforms (App PaaS & Runtime Services)"), which suits an IT firm's view of software clients but is detailed for a pick list. Check how the list looks after the first real profiles.

## Deferred

Matching a client's technology (the Technology block) with the technologies of our employees and role needs in `09`, for example to suggest which employees fit a client. The two lists are not linked: akta.pro describes technology in free text and our technologies are a maintained list.

Refreshing a profile, pre-filling the Industry list with a one-time run of free searches, news signals for companies (0.1 credit per request and 0.01 per article), other sections (management, financial estimate, product offering), headcount trends and job posts, fetching the companies already in the application in one go, and alerts when a company's information changes.
