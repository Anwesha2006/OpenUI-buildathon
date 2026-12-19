import { noteSearch } from "./health";
import "server-only";
import { randomUUID } from "node:crypto";
import { check, Fault, type Frame } from "../contracts";
import { guidedCase, view, type Session } from "./game";
import { locked, once, reserve } from "./db";
import { enabled } from "./auth";
import { expand } from "./operation";
import { discover, execute, inspect, usd } from "./monid";
import { compile, compose } from "./gateway";
import { validateUI, savedLayout, variants } from "./composition";
type Request = { requestId: string; expectedRevision: number };
function gate(s: Session, r: Request) {
  check(
    s.revision === r.expectedRevision,
    "Mission changed. Resume to refresh.",
    409,
  );
  if (s.error) throw new Fault(503, s.error, "paused");
  if (s.lease) {
    if (s.lease.until > Date.now())
      throw new Fault(
        503,
        "Work is in progress. Resume shortly to check its status.",
        "pending",
        true,
      );
    if (["run", "compile", "console"].includes(s.lease.phase))
      throw new Fault(
        503,
        "A paid request may have completed. Check usage before starting a new mission. This request will not be repeated.",
        "uncertain",
      );
  }
  if (s.mode === "live")
    check(enabled(), "Live services are not configured.", 503);
}
function reason(e: unknown) {
  return e instanceof Fault
    ? e
    : new Fault(502, "Could not verify the service response.", "upstream");
}
export async function progress(owner: string, id: string, r: Request) {
  const start = Date.now(),
    token = randomUUID();
  const work = await locked(owner, id, async (s, q) => {
    check(
      s.mode === "live" && s.status === "acquiring",
      "Not acquiring records.",
      409,
    );
    gate(s, r);
    check(
      await once(q, s, r.requestId),
      "This step was already requested.",
      409,
    );
    if (s.phase === "run") {
      const job = s.job!;
      check(
        !job.runId && !job.started && job.estimate !== undefined && job.input,
      );
      check(
        job.estimate <= usd(process.env.MONID_MAX_ESTIMATED_COST_USD, 0.1),
        "Search exceeds the current mission budget.",
        503,
      );
      job.day = new Date().toISOString().slice(0, 10);
      await reserve(
        q,
        "usd:" + job.day,
        job.estimate,
        usd(process.env.MONID_DAILY_BUDGET_USD, 1),
      );
      job.started = Date.now();
    }
    s.lease = { token, until: Date.now() + 75000, phase: s.phase };
    return s;
  });
  let phase = work.phase,
    job = work.job,
    data = work.data,
    failure: Fault | undefined;
  try {
    switch (phase) {
      case "discover":
        job = await discover(work.theme);
        phase = "inspect";
        break;
      case "inspect":
        job = await inspect(job!);
        phase = "run";
        break;
      case "run":
      case "poll":
        phase = await execute(job!);
        if (phase === "compile") noteSearch();
        break;
      case "compile":
        try {
          job!.compileAttempts = 1;
          data = await compile(work.theme, job!.sources!, false);
        } catch (e) {
          if (reason(e).code !== "invalid_case") throw e;
          job!.compileAttempts = 2;
          data = await compile(work.theme, job!.sources!, true);
        }
        data = work.lead ? guidedCase(data, work.lead) : expand(data);
        phase = "console";
        break;
      default:
        throw new Fault(409, "Stale phase.");
    }
  } catch (e) {
    failure = reason(e);
    if (work.phase === "run" && !job?.runId && failure.code === "transport")
      failure = new Fault(
        502,
        "Monid may have charged this request. Check the run history before starting another case.",
        "uncertain",
      );
  }
  const output = await locked(owner, id, async (s, q) => {
    const canceled = s.status === "abandoned";
    check(canceled || s.lease?.token === token, "Mission has changed.", 409);
    if (
      job?.day &&
      job.estimate !== undefined &&
      job.actual !== undefined &&
      phase !== "poll" &&
      ["poll", "run"].includes(work.phase)
    ) {
      await q("UPDATE sr_limits SET amount=amount+$1 WHERE bucket=$2", [
        job.actual - job.estimate,
        "usd:" + job.day,
      ]);
    }
    if (!failure && job && phase === "inspect") {
      const [hit] = await q(
        "SELECT evidence AS state FROM sr_sources WHERE query=$1 AND saved_at>now()-interval '30 minutes'",
        [job.query],
      );
      if (hit) {
        const cache = hit.state as unknown as Pick<
          NonNullable<Session["job"]>,
          "sources" | "provider" | "endpoint" | "runId"
        >;
        job = { query: job.query, ...cache };
        s.cached = true;
        phase = "compile";
      }
    }
    if (!failure && job?.sources && phase === "compile" && !s.cached) {
      const { provider, endpoint, runId, sources } = job;
      await q(
        "INSERT INTO sr_sources(query,evidence) VALUES($1,$2::text::jsonb) ON CONFLICT(query) DO UPDATE SET evidence=excluded.evidence,saved_at=now()",
        [job.query, JSON.stringify({ provider, endpoint, runId, sources })],
      );
    }
    s.job = job;
    delete s.lease;
    s.revision++;
    if (!canceled) {
      if (failure) {
        if (!failure.retryable || ["run", "compile"].includes(work.phase))
          s.error = failure.message;
      } else {
        s.phase = phase;
        if (data) {
          s.data = data;
          s.status = "ready";
        }
      }
    }
    return view(s);
  });
  console.info({
    requestId: r.requestId,
    phase: work.phase,
    ms: Date.now() - start,
    result: failure?.code ?? phase,
    estimatedMicros: job?.estimate,
    actualMicros: job?.actual,
  });
  if (failure) throw failure;
  return output;
}
export async function consoleStream(owner: string, id: string, r: Request) {
  const token = randomUUID();
  const work = await locked(owner, id, async (s, q) => {
    check(
      s.status === "playing" || s.status === "ready",
      "Mission has ended.",
      409,
    );
    gate(s, r);
    const game = view(s).game!;
    if (!s.ui[s.stage] && s.mode !== "live") {
      const variant =
        s.stage === 0
          ? "split"
          : game.puzzle.kind === "deduction"
            ? "evidence-right"
            : variants[s.stage % variants.length];
      s.ui[s.stage] = validateUI(savedLayout(game, variant), game);
      s.revision++;
    }
    if (!s.ui[s.stage]) {
      s.attempts[s.stage] ??= 0;
      check(
        s.attempts[s.stage] < 2,
        "Console generation limit reached. Start another case.",
        503,
      );
      check(
        await once(q, s, r.requestId),
        "Generation already requested.",
        409,
      );
      s.lease = { token, phase: "console", until: Date.now() + 75000 };
      s.attempts[s.stage]++;
    }
    return s;
  });
  let canceled = false;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder(),
        started = Date.now();
      const emit = (frame: Frame) => {
        if (!canceled)
          controller.enqueue(encoder.encode(JSON.stringify(frame) + "\n"));
      };
      try {
        const game = view(work).game!,
          frozen = work.ui[work.stage];
        if (frozen) {
          emit({ delta: frozen, done: view(work) });
          return;
        }
        let output: string;
        let usedFallback = false;
        try {
          output = await compose(game, emit, work.attempts[work.stage] > 1);
        } catch (e) {
          if (
            reason(e).code === "invalid_ui" &&
            work.attempts[work.stage] < 2 &&
            !canceled
          ) {
            await locked(owner, id, (s) => {
              check(s.lease?.token === token);
              s.attempts[s.stage]++;
            });
            emit({ reset: true });
            try {
              output = await compose(game, emit, true);
            } catch (retryErr) {
              console.warn({
                requestId: r.requestId,
                phase: "console_fallback",
                code: reason(retryErr).code,
              });
              output = validateUI(
                savedLayout(game, variants[work.stage % variants.length]),
                game,
              );
              usedFallback = true;
              emit({ reset: true, delta: output, fallback: true });
            }
          } else {
            console.warn({
              requestId: r.requestId,
              phase: "console_fallback",
              code: reason(e).code,
            });
            output = validateUI(
              savedLayout(game, variants[work.stage % variants.length]),
              game,
            );
            usedFallback = true;
            emit({ reset: true, delta: output, fallback: true });
          }
        }
        const done = await locked(owner, id, (s) => {
          check(
            s.lease?.token === token && s.stage === work.stage,
            "Stage changed.",
            409,
          );
          delete s.lease;
          s.ui[s.stage] = output;
          if (usedFallback) (s.fallbackStages ??= []).push(s.stage);
          s.revision++;
          return view(s);
        });
        emit({ done, ...(usedFallback ? { fallback: true } : {}) });
        console.info({
          requestId: r.requestId,
          phase: "console",
          stage: done.stage,
          fallback: usedFallback,
          ms: Date.now() - started,
        });
      } catch (e) {
        await locked(owner, id, (s) => {
          if (s.lease?.token === token) delete s.lease;
        }).catch(() => {});
        emit({ error: reason(e).message });
        console.warn({
          requestId: r.requestId,
          phase: "console",
          code: reason(e).code,
        });
      } finally {
        if (!canceled) controller.close();
      }
    },
    cancel() {
      canceled = true;
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
