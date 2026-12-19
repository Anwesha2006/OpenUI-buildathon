import postgres from "postgres";
import { readFileSync, mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const sql = ["001_relay.sql", "002_session_json.sql", "003_agency.sql"]
  .map((name) =>
    readFileSync(new URL("../migrations/" + name, import.meta.url), "utf8"),
  )
  .join("\n");
try {
  if (process.env.DATABASE_URL) {
    const db = postgres(process.env.DATABASE_URL, {
      prepare: false,
      connect_timeout: 10,
    });
    try {
      await db.begin(async (tx) => {
        await tx.unsafe(sql);
      });
    } finally {
      await db.end();
    }
  } else if (process.env.LOCAL_POSTGRES === "true" && !process.env.VERCEL) {
    mkdirSync(".local", { recursive: true });
    const db = new PGlite(process.env.RELAY_TEST_DB || ".local/relay");
    await db.exec(sql);
    await db.close();
  } else throw Error();
  console.log(
    "Migrations through 003 complete",
    process.env.DATABASE_URL ? "(managed)" : "(embedded local)",
  );
} catch (error) {
  console.error(
    "Migration failed. Check database settings and access.",
    error.code || "",
  );
  process.exitCode = 1;
}
