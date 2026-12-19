import "server-only";
import { type Profile, rank } from "../agency";
import { check } from "../contracts";
import { type Session, expire } from "./game";
import { type Query, transaction } from "./db";
import { catalogue, story } from "./campaign";
type User = { id: string; name: string; email: string; emailVerified: boolean };
type RecordRow = {
  owner_id: string;
  cycle: number;
  imported?: string;
  chapter: number;
  decision: string;
  finding: string;
  ending?: string;
  xp: number;
  best: number;
  badge: string;
  eligible: number;
};
async function rows(q: Query, sql: string, args: (string | number)[]) {
  return (await q(sql, args)) as unknown as RecordRow[];
}
export async function accountOwner(user: User) {
  return transaction(async (q) => {
    const args = [user.id];
    const known = await rows(
      q,
      "SELECT owner_id FROM sr_profiles WHERE user_id=$1",
      args,
    );
    if (known[0]) return known[0].owner_id;
    await q(
      "INSERT INTO sr_profiles(user_id) VALUES($1) ON CONFLICT DO NOTHING",
      args,
    );
    return (
      await rows(q, "SELECT owner_id FROM sr_profiles WHERE user_id=$1", args)
    )[0].owner_id;
  });
}
async function ledger(q: Query, owner: string, lock = false) {
  const [profile] = await rows(
    q,
    "SELECT cycle,imported FROM sr_profiles WHERE owner_id=$1" +
      (lock ? " FOR UPDATE" : ""),
    [owner],
  );
  check(profile, "Sign in to open the casebook.", 401);
  const completed = await rows(
    q,
    "SELECT chapter,decision,finding,ending FROM sr_campaign WHERE owner_id=$1 AND cycle=$2 ORDER BY chapter",
    [owner, profile.cycle],
  );
  return { ...profile, completed };
}
export async function campaign(q: Query, owner: string, index: number) {
  const { completed, cycle } = await ledger(q, owner, true);
  check(
    index === completed.length,
    "That mission is not active. Reopen the city map.",
    409,
  );
  const [prior] = await q(
    "SELECT state FROM sr_sessions WHERE owner_id=$1 AND state->>'mode'='story' AND state->>'status' IN ('ready','playing') FOR UPDATE",
    [owner],
  );
  if (prior) {
    const s = prior.state;
    if (!expire(s, Date.now())) return { prior: s };
    await q(
      "UPDATE sr_sessions SET state=$1::text::jsonb,revision=$2 WHERE id=$3",
      [JSON.stringify(s), s.revision, s.id],
    );
  }
  return {
    data: story(
      index,
      cycle,
      completed.map((c) => c.decision).filter(Boolean),
      completed.map((c) => c.finding),
    ),
  };
}
function total(entries: RecordRow[]) {
  return entries.reduce((sum, e) => sum + e.xp, 0);
}
export async function award(q: Query, owner: string, s: Session) {
  if (s.status !== "won" || !s.data || s.award) return;
  const { cycle, completed } = await ledger(q, owner, true);
  const d = s.data,
    c = d.chapter,
    story = s.mode === "story",
    live = s.mode === "live";
  if (story) {
    check(
      c === completed.length && d.cycle === cycle,
      "Mission already resolved.",
      409,
    );
    await q(
      "INSERT INTO sr_campaign(owner_id,cycle,chapter,mission,decision,finding,ending) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [owner, cycle, c, s.id, s.decision ?? null, d.finding!, s.ending ?? null],
    );
  }
  const reward = story
    ? "chapter:" + c
    : live
      ? "live:" + s.job?.runId
      : "practice:" + (d.drill ?? s.theme);
  const xp = story ? 180 : live ? 120 : 25;
  const badge = story
    ? (
        {
          0: "First light",
          2: "Line walker",
          5: "Ghost listener",
          8: "City keeper",
        } as Record<number, string>
      )[c!]
    : live
      ? "Open frequency"
      : d.drill === 0
        ? "First shift"
        : undefined;
  const before = total(
    await rows(q, "SELECT xp FROM sr_rewards WHERE owner_id=$1", [owner]),
  );
  const result = await q(
    "INSERT INTO sr_rewards(owner_id,reward,mission,xp,badge) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING xp",
    [owner, reward, s.id, xp, badge ?? null],
  );
  const next = story ? catalogue[c! + 1] : undefined;
  s.award = result.length
    ? {
        xp,
        next: next?.title,
        district:
          next &&
          !catalogue
            .slice(0, c! + 1)
            .some((ch) => ch.district === next.district)
            ? next.district
            : undefined,
        badge,
        rank:
          rank(before) !== rank(before + xp) ? rank(before + xp) : undefined,
      }
    : { xp: 0, next: next?.title };
}
const eligible =
  "owner_id=$1 AND created_at>now()-interval '7 days' AND state->>'mode'='practice' AND state->>'status' IN ('ready','playing','won')";
export async function profile(
  q: Query,
  user: User,
  owner: string,
  guest: string,
): Promise<Profile> {
  const { cycle, completed, imported } = await ledger(q, owner);
  const rewards = await rows(
    q,
    "SELECT xp,badge FROM sr_rewards WHERE owner_id=$1 ORDER BY created_at",
    [owner],
  );
  const history = await q(
    "SELECT state FROM sr_sessions WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 50",
    [owner],
  );
  const [score] = await rows(
    q,
    "SELECT max((state->>'score')::integer) AS best FROM sr_sessions WHERE owner_id=$1",
    [owner],
  );
  return {
    name: user.name,
    email: user.email,
    verified: user.emailVerified,
    cycle,
    xp: total(rewards),
    badges: [...new Set(rewards.map((x) => x.badge).filter(Boolean))],
    best: score.best ?? 0,
    next: completed.length,
    eligible: imported
      ? 0
      : (
          await rows(
            q,
            "SELECT count(*)::int AS eligible FROM sr_sessions WHERE " +
              eligible,
            [guest],
          )
        )[0].eligible,
    history: history.map(({ state: s }) => ({
      id: s.id,
      title: s.data?.title ?? s.theme,
      status: s.status,
      mode: s.mode,
      score: s.score,
    })),
    chapters: catalogue.map((entry, i) => ({
      ...entry,
      intro: i <= completed.length ? entry.intro : "",
      finding: completed[i]?.finding,
      decision: completed[i]?.decision,
      ending: completed[i]?.ending,
    })),
  };
}
export async function updateProfile(
  q: Query,
  owner: string,
  guest: string,
  action: "import" | "restart",
) {
  const { cycle, completed, imported } = await ledger(q, owner, true);
  if (action === "restart") {
    check(completed.length === 9, "Finish the current story first.", 409);
    await q("UPDATE sr_profiles SET cycle=$1 WHERE owner_id=$2", [
      cycle + 1,
      owner,
    ]);
    return;
  }
  if (imported) return;
  const transferred = await q(
    "UPDATE sr_sessions SET owner_id=$2 WHERE " + eligible + " RETURNING state",
    [guest, owner],
  );
  check(transferred.length, "No guest drills available.", 409);
  await q("UPDATE sr_profiles SET imported=$1 WHERE owner_id=$2", [
    guest,
    owner,
  ]);
  for (const { state: s } of transferred) {
    await award(q, owner, s);
    if (s.award)
      await q("UPDATE sr_sessions SET state=$1::text::jsonb WHERE id=$2", [
        JSON.stringify(s),
        s.id,
      ]);
  }
}
