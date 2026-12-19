import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { command, creation, revision, check, Fault } from "@/lib/contracts";
import { identify, sameOrigin, sign, enabled } from "@/lib/server/auth";
import {
  describeDatabaseError,
  insert,
  locked,
  once,
  read,
  reserve,
  transaction,
} from "@/lib/server/db";
import { apply, report, view, newGame } from "@/lib/server/game";
import { capabilities, current } from "@/lib/server/identity";
import {
  accountOwner,
  profile,
  campaign,
  award,
  updateProfile,
} from "@/lib/server/profile";
import { lesson } from "@/lib/server/campaign";
import { fixture } from "@/lib/server/fixtures";
import { progress, consoleStream } from "@/lib/server/workflow";
export const runtime = "nodejs";
export const maxDuration = 90;
const headers = { "Cache-Control": "private, no-store" };
const json = (value: unknown) => NextResponse.json(value, { headers });
async function handle(req: NextRequest) {
  const requestId = randomUUID(),
    start = Date.now();
  const [, , area, id, step, extra] = req.nextUrl.pathname.split("/");
  const post = req.method === "POST";
  try {
    if (post) sameOrigin(req);
    const health = area === "health" && !post;
    const user = await current(req.headers);
    const guest = identify(req, health || !!user);
    const owner = user ? await accountOwner(user) : guest;
    if (health) {
      const active = await transaction(
        async (q) =>
          (
            await q(
              "SELECT state FROM sr_sessions WHERE owner_id=$1 AND (created_at>now()-interval '7 days' OR EXISTS(SELECT 1 FROM sr_profiles WHERE owner_id=$1)) AND state->>'status' IN ('acquiring','ready','playing') ORDER BY created_at DESC LIMIT 1",
              [owner],
            )
          )[0]?.state,
      );
      const res = json({
        live: enabled(),
        ...capabilities(),
        password:
          capabilities().mail ||
          (!process.env.VERCEL &&
            /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(
              process.env.BETTER_AUTH_URL ?? "",
            )),
        player: user
          ? await transaction((q) => profile(q, user, owner, guest))
          : undefined,
        active: active?.id,
        mode: active?.mode,
      });
      res.cookies.set("relay", guest + "." + sign(guest), {
        httpOnly: true,
        sameSite: "lax",
        secure: req.nextUrl.protocol === "https:" || !!process.env.VERCEL,
        path: "/",
        maxAge: 604800,
      });
      return res;
    }
    check(!extra, "Route unavailable.", 404);
    check(Number(req.headers.get("content-length") ?? 0) < 4096);
    let body: unknown = null;
    if (post) {
      const raw = await req.text();
      check(raw.length <= 4096);
      try {
        body = JSON.parse(raw);
      } catch {
        throw new Fault(400, "Invalid JSON.");
      }
    }
    if (area === "profile" || area === "campaign") {
      check(user, "Please sign in.", 401);
      if (post) {
        const { action } = z
          .strictObject({ action: z.enum(["import", "restart"]) })
          .parse(body);
        await transaction((q) => updateProfile(q, owner, guest, action));
      }
      return json(await transaction((q) => profile(q, user, owner, guest)));
    }
    check(area === "missions", "Route unavailable.", 404);
    if (post && !id) {
      const input = creation.parse(body);
      check(
        !input.lead ||
          (input.mode !== "story" &&
            input.drill === undefined &&
            !input.replay &&
            input.difficulty === "relaxed"),
      );
      if (input.mode === "story")
        check(user, "Sign in to play the campaign.", 401);
      check((input.mode === "story") === (input.chapter !== undefined));
      check(
        input.mode === "practice" ||
          (!input.replay && input.drill === undefined),
      );
      if (input.mode === "live" && !enabled())
        throw new Fault(
          503,
          "Live missions need Monid and OpenUI credentials, a model and live mode enabled. You can play a saved practice case now.",
          "setup",
        );
      return json(
        await transaction(async (q) => {
          const prior = (
            await q(
              "SELECT state FROM sr_sessions WHERE owner_id=$1 AND request_id=$2",
              [owner, input.requestId],
            )
          )[0];
          if (prior) return view(prior.state);
          let data =
            input.mode === "practice" ? fixture(input.theme) : undefined;
          if (input.drill !== undefined) data = lesson(input.drill);
          if (input.chapter !== undefined) {
            const run = await campaign(q, owner, input.chapter);
            if (run.prior) return view(run.prior);
            data = run.data;
          }
          if (input.replay) {
            const original = await read(q, owner, input.replay);
            check(
              input.mode === "practice" &&
                original.theme === input.theme &&
                original.data &&
                original.mode !== "story" &&
                ["won", "expired"].includes(original.status),
            );
            data = original.data;
            input.lead = original.lead;
          }
          const session = newGame(input, data);
          const created = await insert(q, owner, input.requestId, session);
          if (!created)
            return view(
              (
                await q(
                  "SELECT state FROM sr_sessions WHERE owner_id=$1 AND request_id=$2",
                  [owner, input.requestId],
                )
              )[0].state,
            );
          const hour = Math.floor(Date.now() / 3600000);
          const day = new Date().toISOString().slice(0, 10);
          const ip = process.env.VERCEL
            ? (req.headers.get("x-vercel-forwarded-for") ?? "local")
            : "local";
          for (const key of [owner, sign(ip)])
            await reserve(
              q,
              input.mode + ":" + hour + ":" + key,
              1,
              input.mode === "live" ? 6 : 100,
            );
          if (input.mode === "live") {
            const dailyCap = Number(process.env.LIVE_DAILY_MISSION_CAP ?? 50);
            await reserve(
              q,
              "live_day:" + day,
              1,
              Number.isSafeInteger(dailyCap) && dailyCap >= 0 ? dailyCap : 50,
            );
          }
          await q(
            "DELETE FROM sr_sessions s WHERE created_at<now()-interval '7 days' AND NOT EXISTS (SELECT 1 FROM sr_profiles p WHERE p.owner_id=s.owner_id)",
          );
          await q(
            "DELETE FROM sr_limits WHERE created_at<now()-interval '8 days'",
          );
          return view(session);
        }),
      );
    }
    z.uuid().parse(id);
    if (!post && !step) return json(await locked(owner, id, (s) => view(s)));
    if (!post && step === "debrief")
      return json(await locked(owner, id, (s) => report(s)));
    if (!post && step === "source") {
      const file = req.nextUrl.searchParams.get("file");
      const url = await locked(owner, id, (s) => {
        check(file && s.opened.includes(file));
        const source = s.data?.files.find((f) => f.id === file)?.sourceId;
        return s.data?.sources.find((t) => t.id === source)?.url;
      });
      check(url && url.startsWith("https://"));
      return NextResponse.redirect(url, { headers });
    }
    if (post && step === "actions") {
      const action = command.parse(body);
      return json(
        await locked(owner, id, async (s, q) => {
          if (await once(q, s, action.requestId)) {
            apply(s, action, Date.now());
            if (user && s.status === "won") await award(q, owner, s);
          }
          return view(s);
        }),
      );
    }
    if (post && step === "progress")
      return json(await progress(owner, id, revision.parse(body)));
    if (post && step === "ui")
      return await consoleStream(owner, id, revision.parse(body));
    throw new Fault(404, "Unknown route.");
  } catch (e) {
    const f =
      e instanceof Fault
        ? e
        : e instanceof z.ZodError
          ? new Fault(400, "Check the submitted data.")
          : new Fault(
              503,
              "Relay storage unavailable. Check the database and migration, then retry.",
              "storage",
              true,
            );
    const isKnown = e instanceof Fault || e instanceof z.ZodError;
    console.warn({
      requestId,
      step: step ?? area,
      code: f.code,
      status: f.status,
      ms: Date.now() - start,
      ...(!isKnown ? { error: describeDatabaseError(e) } : {}),
    });
    return NextResponse.json(
      { requestId, code: f.code, message: f.message, retryable: f.retryable },
      { status: f.status, headers },
    );
  }
}
export { handle as GET, handle as POST };
