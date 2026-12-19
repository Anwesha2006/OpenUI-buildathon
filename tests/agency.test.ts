import { it, expect, vi, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { newGame, apply, view, type Session } from "../src/lib/server/game";
import { story, lesson } from "../src/lib/server/campaign";
import { savedLayout, validateUI } from "../src/lib/server/composition";
import {
  accountOwner,
  award,
  campaign,
  profile,
  updateProfile,
} from "../src/lib/server/profile";
import { transaction, type Query, insert, locked } from "../src/lib/server/db";
import { type Intent, command } from "../src/lib/contracts";
import { expand } from "../src/lib/server/operation";
import { fixture } from "../src/lib/server/fixtures";
import { makeAuth } from "../src/lib/server/identity";
const uuid = () => crypto.randomUUID();
const setup = {
  mode: "story",
  difficulty: "relaxed",
  theme: "Lost Places",
  requestId: uuid(),
} as const;
function act(s: Session, payload: Intent) {
  apply(
    s,
    command.parse({ payload, expectedRevision: s.revision, requestId: uuid() }),
    Date.now(),
  );
}
function solve(s: Session, choice = 0) {
  const d = s.data!;
  for (let stage = 0; stage < d.puzzles.length; stage++) {
    const game = view(s).game!;
    expect(JSON.stringify(view(s))).not.toMatch(
      /"keys"|"endingMap"|"sources"|"answer":/,
    );
    s.ui[stage] = validateUI(savedLayout(game), game);
    if (!stage) act(s, { action: "START" });
    const { kind, size } = game.puzzle,
      key = d.keys[stage];
    const payload: Intent = {
      action: "SUBMIT_PUZZLE",
      stage,
      selection: size ? [] : kind === "decision" ? ["n" + choice] : key,
      code: size ? key[0] : undefined,
      answer: kind === "deduction" ? d.answer : undefined,
    };
    if (kind === "graph") {
      expect(() => act(s, payload)).toThrow();
      for (const id of key) act(s, { action: "OPEN_EVIDENCE", id });
      act(s, {
        action: "OPEN_EVIDENCE",
        id: d.files.find((f) => !key.includes(f.id))!.id,
      });
      act(s, {
        ...payload,
        selection: [key[0], d.files.find((f) => !key.includes(f.id))!.id],
      });
      expect(s.stage).toBe(stage);
    }
    if (size) {
      act(s, { ...payload, code: "0".repeat(size) });
      expect(s.stage).toBe(stage);
    }
    act(s, payload);
  }
  expect(s.status).toBe("won");
}
it("plays all ten training options and every OpenUI instrument without providers", () => {
  for (let i = 0; i < 10; i++)
    solve(newGame({ ...setup, mode: "practice" }, lesson(i)));
});
it("courier and tape choices change routes and endings", () => {
  expect(story(4, 1, ["Shelter"]).keys[0]).not.toEqual(story(4).keys[0]);
  expect(story(6, 1, ["Trust"]).keys[1]).not.toEqual(story(6).keys[1]);
  const endings = new Set();
  for (const flags of [[], ["Trust"], ["Shelter"], ["Trust", "Shelter"]])
    for (const choice of [0, 1]) {
      const s = newGame(setup, story(8, 1, flags));
      solve(s, choice);
      endings.add(s.ending);
    }
  expect(endings.size).toBe(6);
});
it("builds a source-linked instrument sequence and validates all stages", () => {
  const d = fixture("Science Archive");
  d.puzzles[1].prompt = "Identify the probe using “Jupiter” and “Neptune”.";
  const full = expand(d);
  expect(full.puzzles.map((p) => p.kind)).toEqual([
    "sort",
    "sequence",
    "tune",
    "cipher",
    "graph",
    "deduction",
  ]);
  const s = newGame({ ...setup, mode: "live" }, full);
  solve(s);
});
const db = new PGlite();
afterAll(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await db.close();
});
it("migrates twice, recovers saves, awards each case once, persists branches and imports practice", async () => {
  for (let i = 0; i < 2; i++)
    for (const file of ["001_relay", "002_session_json", "003_agency"])
      await db.exec(readFileSync("migrations/" + file + ".sql", "utf8"));
  vi.stubGlobal(
    "relayDB",
    Promise.resolve({
      client: db,
      transaction: (fn: (q: Query) => Promise<unknown>) =>
        db.transaction((tx) =>
          fn(async (sql, p) => (await tx.query(sql, p)).rows as never),
        ),
    }),
  );
  const user = {
    id: uuid(),
    name: "Delta",
    email: "ops@example.org",
    emailVerified: false,
  };
  await db.query("INSERT INTO sr_users(id,name,email) VALUES($1,$2,$3)", [
    user.id,
    user.name,
    user.email,
  ]);
  const owner = await accountOwner(user),
    guest = uuid();
  for (let i = 0; i < 9; i++) {
    const d = (await transaction((q) => campaign(q, owner, i))).data!;
    const s = newGame(setup, d);
    await transaction((q) => insert(q, owner, uuid(), s));
    await locked(owner, s.id, async (t, q) => {
      solve(t);
      await award(q, owner, t);
      await award(q, owner, t);
    });
    expect((await locked(owner, s.id, (t) => t)).award?.xp).toBe(180);
  }
  const end = await transaction((q) => profile(q, user, owner, guest));
  expect(end.next).toBe(9);
  expect(end.xp).toBe(1620);
  expect(end.chapters[8].ending).toContain("borrowed");
  const copy = newGame({ ...setup, mode: "practice" }, lesson(0));
  solve(copy);
  await transaction((q) => insert(q, guest, uuid(), copy));
  await transaction((q) => updateProfile(q, owner, guest, "import"));
  await transaction((q) => updateProfile(q, owner, guest, "import"));
  expect((await transaction((q) => profile(q, user, owner, guest))).xp).toBe(
    1645,
  );
  await expect(locked(guest, copy.id, (t) => t)).rejects.toThrow();
  await transaction((q) => updateProfile(q, owner, guest, "restart"));
  expect((await transaction((q) => profile(q, user, owner, guest))).next).toBe(
    0,
  );
}, 60000);
it("verifies email and resets passwords using Better Auth and a test mail transport", async () => {
  const base = "http://localhost:3000";
  vi.stubEnv("BETTER_AUTH_URL", base);
  vi.stubEnv("BETTER_AUTH_SECRET", uuid() + uuid());
  vi.stubEnv("RESEND_API_KEY", "test");
  vi.stubEnv("EMAIL_FROM", "test@example.com");
  let link = "";
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, init) => {
      link = JSON.parse(init.body).text.split("\n")[2];
      return Response.json({ id: "test" });
    }),
  );
  const auth = await makeAuth();
  const email = "mail@example.com",
    password = "Old-11-Cloud-84";
  await auth.api.signUpEmail({ body: { email, password, name: "Cloud" } });
  expect(link).toContain("verify-email");
  await auth.api.verifyEmail({
    query: { token: new URL(link).searchParams.get("token")! },
  });
  await auth.api.requestPasswordReset({ body: { email, redirectTo: base } });
  expect(link).toContain("reset-password");
  const token = new URL(link).pathname.split("/").at(-1)!;
  await auth.api.resetPassword({
    body: { token, newPassword: "New-11-Cloud-84" },
  });
  await expect(
    auth.api.signInEmail({ body: { email, password } }),
  ).rejects.toThrow();
  const signed = await auth.api.signInEmail({
    body: { email, password: "New-11-Cloud-84" },
  });
  expect(signed.user.emailVerified).toBe(true);
}, 30000);
