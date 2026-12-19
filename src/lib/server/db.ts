import "server-only";
import postgres from "postgres";
import { mkdirSync } from "node:fs";
import { Fault, check } from "../contracts";
import { expire, type Session } from "./game";
type Row = { state: Session; revision: number; amount: string };
export type Query = (
  sql: string,
  params?: (string | number | null)[],
) => Promise<Row[]>;
type DB = {
  client: ReturnType<typeof postgres> | import("@electric-sql/pglite").PGlite;
  transaction: <T>(run: (q: Query) => Promise<T>) => Promise<T>;
};
const scope = globalThis as typeof globalThis & { relayDB?: Promise<DB> };
async function connect(): Promise<DB> {
  if (process.env.DATABASE_URL) {
    const db = postgres(process.env.DATABASE_URL, {
      prepare: false,
      max: 4,
      idle_timeout: 20,
      connect_timeout: 8,
    });
    return {
      client: db,
      transaction: <T>(run: (q: Query) => Promise<T>) =>
        db.begin((tx) =>
          run(
            async (sql, p = []) =>
              (await tx.unsafe(sql, p)) as unknown as Row[],
          ),
        ) as Promise<T>,
    };
  }
  if (process.env.LOCAL_POSTGRES !== "true" || process.env.VERCEL)
    throw new Fault(
      503,
      "Configure PostgreSQL before connecting to the relay.",
    );
  const { PGlite } = await import("@electric-sql/pglite");
  mkdirSync(".local", { recursive: true });
  const db = new PGlite(process.env.RELAY_TEST_DB || ".local/relay");
  await db.waitReady;
  return {
    client: db,
    transaction: (run) =>
      db.transaction((tx) =>
        run(async (sql, p) => (await tx.query<Row>(sql, p)).rows),
      ),
  };
}
export function connection() {
  return (scope.relayDB ??= connect().catch((e) => {
    delete scope.relayDB;
    throw e;
  }));
}
export async function transaction<T>(run: (q: Query) => Promise<T>) {
  return (await connection()).transaction(run);
}
export async function reserve(
  q: Query,
  bucket: string,
  amount: number,
  limit: number,
) {
  check(
    Number.isSafeInteger(amount) &&
      amount >= 0 &&
      Number.isSafeInteger(limit) &&
      limit >= 0,
    "Invalid spending limit.",
    503,
  );
  const rows = await q(
    "INSERT INTO sr_limits(bucket,amount) VALUES($1,$2) ON CONFLICT(bucket) DO UPDATE SET amount=sr_limits.amount+excluded.amount RETURNING amount",
    [bucket, amount],
  );
  if (Number(rows[0].amount) > limit)
    throw new Fault(
      429,
      bucket.startsWith("usd")
        ? "The daily Monid budget is exhausted."
        : "Too many missions. Try again next hour.",
      "limit",
    );
}
export async function read(q: Query, owner: string, id: string) {
  const [row] = await q(
    "SELECT state FROM sr_sessions WHERE id=$1 AND owner_id=$2 AND (created_at>now()-interval '7 days' OR EXISTS(SELECT 1 FROM sr_profiles WHERE owner_id=$2)) FOR UPDATE",
    [id, owner],
  );
  check(row, "Mission not found or session has ended.", 404);
  return row.state;
}
export async function insert(
  q: Query,
  owner: string,
  requestId: string,
  s: Session,
) {
  const [row] = await q(
    "INSERT INTO sr_sessions(id,owner_id,request_id,revision,state) VALUES($1,$2,$3,0,$4::text::jsonb) ON CONFLICT(owner_id,request_id) DO NOTHING RETURNING state",
    [s.id, owner, requestId, JSON.stringify(s)],
  );
  return row?.state;
}
export function locked<T>(
  owner: string,
  id: string,
  fn: (s: Session, q: Query) => Promise<T> | T,
) {
  return transaction(async (q) => {
    const s = await read(q, owner, id);
    const before = JSON.stringify(s);
    expire(s, Date.now());
    const result = await fn(s, q);
    if (before !== JSON.stringify(s))
      await q(
        "UPDATE sr_sessions SET state=$1::text::jsonb, revision=$2, expires_at=$3 WHERE id=$4",
        [
          JSON.stringify(s),
          s.revision,
          s.expires === null ? null : new Date(s.expires).toISOString(),
          s.id,
        ],
      );
    return result;
  });
}
export async function once(q: Query, s: Session, rid: string) {
  return (
    (
      await q(
        "INSERT INTO sr_actions VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING result_revision",
        [s.id, rid, s.revision + 1],
      )
    ).length > 0
  );
}
