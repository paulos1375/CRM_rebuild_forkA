# Skill sources and modifications

Third-party skills in this folder were reviewed before installation (2026-11-20):
every script and main SKILL.md was read, and all reference files were scanned for
risky instructions (fetching, executing, exfiltrating). Nothing suspicious was found.
Skills are pinned to the commits below so the base does not drift between the two
build arms. To update one, re-review it, then change the pin here.

## From the Claude Code Template Vault (local)
`consensus`, `debate`, `grill-me`, `prd-to-backlog`, `security-audit`, `ship`,
`write-a-skill`. Source: `~/Developer/ClaudeCodeVault`.
Removed as not relevant here: `email-labeler`, `mcp-to-skill`, agent `vercel-ai-sdk-expert`.

## Supabase (official)
Repo: `supabase/agent-skills`, commit `c9be0e931b7930f7d02126d04774d904c381e7d7` (2026-10-02)
- `supabase`
- `supabase-postgres-best-practices`

Only the skill folders were copied. The repo's `.mcp.json`, scripts and tests were not.
Note: the `supabase` skill tells the agent to fetch Supabase docs from supabase.com and to
use the Supabase MCP server. Project rule: the MCP server is NOT connected in either build arm.

## Vercel (official)
Repo: `vercel-labs/agent-skills`, commit `1a2c79d4e6c4a2283dc2c614b6538cbe1ed5ca62` (2026-10-27)
- `react-best-practices` (unchanged)
- `composition-patterns` (unchanged)
- `web-design-guidelines` (MODIFIED, see below)

Not installed: `vercel-optimize` (89 scripts, needs Vercel account metrics), deploy skills,
token skills, React Native, view transitions, writing guidelines.

### Modification: web-design-guidelines
The original fetched its rules from the `main` branch of
`vercel-labs/web-interface-guidelines` on every run. The rules are now a pinned local copy:
- `web-design-guidelines/guidelines.md`, downloaded 2026-11-20 from
  `https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md`
- sha256 `d246b026f4f29b5823a9cc857f9edf3d2507002e055e32040cadeaf3b38e0234`
- `SKILL.md` rewritten to read the local file and never fetch. Refresh deliberately, by
  re-downloading, reading the diff, and updating the hash above.

## Playwright (community)
Repo: `lackeyjb/playwright-skill` (MIT), commit `dd47a6a023e249eb1b36e9e943eab89d0900865d` (2026-08-14)
- `playwright-skill`

### Modifications
- Removed the `allowed-tools: Bash(node:*) Bash(npm:*) Read Write` line from `SKILL.md`, so
  normal permission prompts apply when it runs code.
- `package.json` setup script changed from `npm install && ...` to
  `npm ci --ignore-scripts && ...`, so dependencies install strictly from the lockfile and
  without dependency install scripts.
- Added `.gitignore` for `node_modules/`.
- Setup has NOT been run yet. When needed: `cd .claude/skills/playwright-skill && npm run setup`
  (downloads Playwright and Chromium, roughly 150 MB).

## Removed from this project copy
`consensus` and `debate` were removed because they work by spawning extra subagents. They remain in the base and are only useful for refining the provisional lists in the spec.
