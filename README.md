# CRM

A small CRM (companies, contacts, opportunities) for an IT firm's sales team. A learning prototype: all people, deals and notes are fictional, and the demo companies are real Fortune 500 names so that logos can be shown.

**Stack:** Next.js 16 (App Router) with TypeScript, Tailwind and shadcn/ui, Supabase Postgres, deployed on Vercel.

## Where to read

| You want to | Read |
|---|---|
| Understand the code | [`docs/`](docs/README.md): architecture, code map, data model, rules, security, testing |
| Know what the product should do | [`spec/`](spec/00-overview.md): the specification, the source of truth |
| See what is done and what is open | [`plan.md`](plan.md) |
| Work on it with Claude Code | [`CLAUDE.md`](CLAUDE.md) |

## Quick start

```text
npm install
# .env.local needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY, see docs/05-security-and-operations.md
npm run dev          # http://localhost:3000
npm test             # unit tests
npm run typecheck && npm run lint && npm run build
```

Browser tests, migrations and the seed data are described in [docs/06-testing-and-how-to.md](docs/06-testing-and-how-to.md) and [docs/03-data-model.md](docs/03-data-model.md).
