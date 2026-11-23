# Assumptions made while writing the documentation

Written on 24 Nov 2026 while you were asleep, with no one to ask. Everything here is a choice I made or something I could not verify. Please read it and tell me what to change.

## Choices about the documentation itself

1. **Audience.** A developer who knows TypeScript and React but not this codebase, and maybe not Next.js 16's `cacheComponents`. Not an end user, not a manager.
2. **Depth.** You asked for "not too lengthy" and for the tech stack, components and how they work together. So: six short pages, about 750 lines in total, diagram first, no per-function API reference, no per-component props. The spec is linked, not repeated.
3. **Format.** Markdown with Mermaid diagrams in a new `docs/` folder. I chose Mermaid because GitHub renders it with no tooling. In VS Code you need a Mermaid preview extension. I did not publish the docs anywhere else (no Artifact, no wiki).
4. **A root `README.md`.** The repo had none. I added a very short one that points to `docs/`, `spec/` and the commands, because it is the first thing a new developer opens.
5. **A pointer in `CLAUDE.md`** to the docs, so future sessions keep them up to date.
6. **A diagram checker, `scripts/check-docs-diagrams.js`.** It renders every Mermaid block in a headless browser and fails on a syntax error. It loads Mermaid 11 from the jsdelivr CDN at a pinned version, so it needs internet access. I assumed that is acceptable for a developer tool.
7. **Language.** English, like everything else in the project.
8. **Dates and numbers** (line counts, about 290 tests, 12 browser scripts, about 240 function points) are as of 24 Nov 2026 and will go stale. The function point figure is my informal IFPUG-style count, not a certified one.

## Simplifications in the diagrams

- The **entity diagram** leaves out `created_by`, `owner` and `updated_at` columns and the update triggers, to stay readable.
- The **sequence diagrams** show the normal path and one error branch; they leave out `try/catch` and logging.
- The **layer diagram** shows the intended rules. I did not run a dependency checker to prove no file breaks them. I only checked the folders by reading the code.
- The **stage diagram** draws one representative arrow for "back" and "reopen"; any open stage can be targeted, the gates decide.

## Things I could not verify

- **Vercel dashboard settings** (Deployment Protection for all deployments, environment variables per environment). I checked from outside with real requests and with `vercel env ls`, but I cannot see the dashboard.
- **Supabase project settings** such as whether the Data API is exposed. I checked what an outside caller can do (nothing) but not the setting itself.
- **Logo.dev's terms about caching or storing logos.** I could not find them. I assumed that serving a logo with a long HTTP and server cache is normal use of a logo CDN, and I avoided storing permanent copies in the database.
- **That the Mermaid diagrams render in your viewer.** They render in the checker script (Mermaid 11) and should render on GitHub.

## Things I noticed that you may want to decide

- **One shared database** for local development, previews and production. A seed reload or migration hits all of them. A separate database for development would be safer.
- **Lists load every row and filter in memory.** Fine for about 1,000 records, not for tens of thousands (see the scale notes in `plan.md`).
- **ESLint 9 is deprecated** and the upgrade is parked.
- **Still undecided:** the 200-character cap on optional fields such as website and industry, and a "Reactivate" button for propositions.
- **No full Content Security Policy** yet (needs a nonce setup).
- **No automated accessibility scan.** Adding one means a new development dependency.
- **The docs will go stale** unless they are updated with the code. The checker only catches broken diagrams, not outdated ones.

## Git

The docs are on a branch called `docs`, created from `text-limits`, which holds finished but unpushed work (the 5,000-character limit and unique proposition names). Nothing is pushed or merged. I changed no application code for the documentation.
