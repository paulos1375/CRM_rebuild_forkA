import { createHash } from "node:crypto";
import { connect } from "node:net";
import { Client, type ClientConfig } from "pg";

// DBOS trial (branch dbos-trial, removed with the trial). Hand-copying hidden secrets between Vercel and the Supabase
// Vault went wrong again and again, so this writes the two values the deployment already has into the Vault, from the
// server. Nothing is shown or logged except a length and the first 8 characters of a hash. It only runs on a preview.

const SECRETS: { vault: string; env: "VERCEL_AUTOMATION_BYPASS_SECRET" | "CRON_SECRET" }[] = [
  { vault: "vercel_bypass_secret", env: "VERCEL_AUTOMATION_BYPASS_SECRET" },
  { vault: "dbos_cron_secret", env: "CRON_SECRET" },
];

/** Opens a plain TCP connection to the host of the address, to tell a blocked network from a TLS or login problem. */
function tcpProbe(host: string, port: number): Promise<string> {
  return new Promise((resolve) => {
    const started = Date.now();
    const socket = connect({ host, port, timeout: 6000 });
    socket.once("connect", () => {
      socket.destroy();
      resolve(`tcp ${host}:${port} connected in ${Date.now() - started} ms`);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(`tcp ${host}:${port} TIMEOUT after 6000 ms (the network drops the connection)`);
    });
    socket.once("error", (error) => resolve(`tcp ${host}:${port} error: ${error.message}`));
  });
}

/** Tries to log in with a config and says how long it took, or why it failed. Closes the client again. */
async function tryLogin(label: string, config: ClientConfig): Promise<{ client: Client | null; line: string }> {
  const started = Date.now();
  const client = new Client({ ...config, connectionTimeoutMillis: 10_000, statement_timeout: 10_000 });
  try {
    await client.connect();
    return { client, line: `login (${label}) ok in ${Date.now() - started} ms` };
  } catch (error) {
    await client.end().catch(() => undefined);
    return { client: null, line: `login (${label}) failed after ${Date.now() - started} ms: ${error instanceof Error ? error.message : "unknown error"}` };
  }
}

export async function syncSecretsToVault(): Promise<string[]> {
  if (process.env.VERCEL_ENV !== "preview") return ["Refused: this only runs on a preview deployment."];
  const connectionString = process.env.DBOS_SYSTEM_DATABASE_URL;
  if (!connectionString) return ["Refused: no database address on this deployment."];

  const report: string[] = [];
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return ["Refused: the database address is not a valid URL."];
  }
  report.push(`address: host ${url.hostname}, port ${url.port || "(none)"}, user ${url.username ? "set" : "missing"}, database ${url.pathname.slice(1) || "(none)"}, options ${[...url.searchParams.keys()].join(",") || "(none)"}`);
  report.push(await tcpProbe(url.hostname, Number(url.port) || 5432));

  const first = await tryLogin("as written in the address", { connectionString });
  report.push(first.line);
  let client = first.client;
  if (!client) {
    const second = await tryLogin("with TLS, certificate not checked", { connectionString, ssl: { rejectUnauthorized: false } });
    report.push(second.line);
    client = second.client;
  }
  if (!client) return report;

  try {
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
