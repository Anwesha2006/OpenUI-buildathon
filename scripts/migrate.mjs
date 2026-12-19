import postgres from "postgres";
import { readFileSync, mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const expectedTables = [
  "sr_accounts",
  "sr_actions",
  "sr_auth_limits",
  "sr_auth_sessions",
  "sr_campaign",
  "sr_limits",
  "sr_profiles",
  "sr_rewards",
  "sr_sessions",
  "sr_sources",
  "sr_users",
  "sr_verifications",
];
const sql = ["001_relay.sql", "002_session_json.sql", "003_agency.sql"]
  .map((name) =>
    readFileSync(new URL("../migrations/" + name, import.meta.url), "utf8"),
  )
  .join("\n");
const redact = (value) =>
  String(value)
    .replace(/postgres(?:ql)?:\/\/\S+/gi, "[REDACTED_DATABASE_URL]")
    .replace(/(password|token|secret)=([^&\s]+)/gi, "$1=[REDACTED]")
    .slice(0, 300);
try {
  let tables = [];
  if (process.env.DATABASE_URL) {
    const db = postgres(process.env.DATABASE_URL, {
      prepare: false,
      connect_timeout: 10,
    });
    try {
      await db`SELECT 1`;
      await db.begin(async (tx) => {
        await tx.unsafe(sql);
      });
      tables = (
        await db`
          SELECT table_name
          FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name LIKE 'sr_%'
          ORDER BY table_name
        `
      ).map((r) => r.table_name);
    } finally {
      await db.end();
    }
  } else if (process.env.LOCAL_POSTGRES === "true" && !process.env.VERCEL) {
    mkdirSync(".local", { recursive: true });
    const db = new PGlite(process.env.RELAY_TEST_DB || ".local/relay");
    await db.query("SELECT 1");
    await db.exec(sql);
    tables = (
      await db.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'sr_%' ORDER BY table_name",
      )
    ).rows.map((r) => r.table_name);
    await db.close();
  } else {
    throw Object.assign(
      new Error("Set DATABASE_URL (or LOCAL_POSTGRES=true off Vercel)."),
      { code: "CONFIG_MISSING" },
    );
  }
  const missing = expectedTables.filter((t) => !tables.includes(t));
  if (missing.length) {
    throw Object.assign(
      new Error("Missing tables after migration: " + missing.join(", ")),
      { code: "SCHEMA_INCOMPLETE" },
    );
  }
  console.log(
    "Migrations through 003 complete",
    process.env.DATABASE_URL ? "(managed)" : "(embedded local)",
    "— verified",
    tables.length,
    "tables",
  );
} catch (error) {
  console.error("Migration failed. Check database settings and access.", {
    name: error?.name,
    code: error?.code,
    severity: error?.severity,
    message: error?.message ? redact(error.message) : undefined,
    detail: error?.detail ? redact(error.detail) : undefined,
    hint: error?.hint ? redact(error.hint) : undefined,
    table: error?.table_name,
    column: error?.column_name,
  });
  process.exitCode = 1;
}
