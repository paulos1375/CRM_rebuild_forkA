import { createHash } from "node:crypto";
import { Client } from "pg";

// DBOS trial (branch dbos-trial, removed with the trial). Hand-copying hidden secrets between Vercel and the Supabase
// Vault went wrong again and again, so this writes the two values the deployment already has into the Vault, from the
// server. Nothing is shown or logged except a length and the first 8 characters of a hash. It only runs on a preview.

const SECRETS: { vault: string; env: "VERCEL_AUTOMATION_BYPASS_SECRET" | "CRON_SECRET" }[] = [
  { vault: "vercel_bypass_secret", env: "VERCEL_AUTOMATION_BYPASS_SECRET" },
  { vault: "dbos_cron_secret", env: "CRON_SECRET" },
];

export async function syncSecretsToVault(): Promise<string[]> {
  if (process.env.VERCEL_ENV !== "preview") return ["Refused: this only runs on a preview deployment."];
  const connectionString = process.env.DBOS_SYSTEM_DATABASE_URL;
  if (!connectionString) return ["Refused: no database address on this deployment."];

  const client = new Client({ connectionString, connectionTimeoutMillis: 10_000, statement_timeout: 10_000 });
  const report: string[] = [];
  try {
    await client.connect();
    await client.query("begin");
    for (const { vault, env } of SECRETS) {
      const value = process.env[env];
      if (!value) {
        report.push(`${vault}: skipped, ${env} is not set on this deployment`);
        continue;
      }
      const existing = await client.query<{ id: string }>("select id from vault.secrets where name = $1", [vault]);
      if (existing.rows.length > 0) {
        await client.query("select vault.update_secret($1::uuid, $2)", [existing.rows[0].id, value]);
      } else {
        await client.query("select vault.create_secret($1, $2, $3)", [value, vault, "DBOS trial"]);
      }
      const hash8 = createHash("sha256").update(value).digest("hex").slice(0, 8);
      report.push(`${vault}: ${existing.rows.length > 0 ? "updated" : "created"} (${value.length} characters, hash ${hash8})`);
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    report.push(`Failed: ${error instanceof Error ? error.message : "unknown error"}`);
  } finally {
    await client.end().catch(() => undefined);
  }
  return report;
}
