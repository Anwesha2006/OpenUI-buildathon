import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import {
  check,
  type Command,
  type Report,
  type Setup,
  type Source,
  type Stage,
  type Status,
  type View,
} from "../contracts";
export type CaseData = {
  title: string;
  brief: string;
  files: Stage["files"];
  sources: Source[];
  puzzles: Stage["puzzle"][];
  keys: string[][];
  finding?: string;
  chapter?: number;
  cycle?: number;
  drill?: number;
  endingMap?: Record<string, string>;
  flags?: string[];
  tutorial?: boolean;
  answer: string;
  hints: string[];
  reason: string;
};
export type Job = {
  provider: string;
  endpoint: string;
  query: string;
  input?: Record<string, unknown>;
  estimate?: number;
  runId?: string;
  started?: number;
  polls?: number;
  sources?: Source[];
  actual?: number;
  day?: string;
};
export type Session = Pick<Setup, "mode" | "theme" | "difficulty"> & {
  id: string;
  revision: number;
  stage: number;
  links?: string[][];
  decision?: string;
  ending?: string;
  award?: Report["award"];
  cached?: boolean;
  draft?: View["draft"];
  status: Status;
  opened: string[];
  pinned: string[];
  hints: number[];
  wrong: number;
  started: number | null;
  expires: number | null;
  finished: number | null;
  score: number | null;
  feedback: string;
  submitted: string[];
  data?: CaseData;
  ui: string[];
  phase: string;
  job?: Job;
  lease?: { token: string; until: number; phase: string };
  error?: string;
  attempts: number[];
};
export function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
export function newGame(
  { theme, mode, difficulty }: Setup,
  data?: CaseData,
): Session {
  return {
    theme,
    mode,
    difficulty,
    id: randomUUID(),
    revision: 0,
    stage: 0,
    status: data ? "ready" : "acquiring",
    opened: [],
    pinned: [],
    hints: [],
    wrong: 0,
    started: null,
    expires: null,
    finished: null,
    score: null,
    feedback: "",
    submitted: [],
    data,
    ui: [],
    phase: data ? "console" : "discover",
    attempts: Array(12).fill(0),
  };
}
export function expire(s: Session, now: number) {
  if (s.status === "playing" && s.expires !== null && now >= s.expires) {
    s.status = "expired";
    s.finished = s.expires;
    s.revision++;
    delete s.lease;
    return true;
  }
  return false;
}
export function view(s: Session, now = Date.now()): View {
  const {
    id,
    mode,
    theme,
    difficulty,
    status,
    stage,
    revision,
    opened,
    pinned,
    hints,
    wrong,
    expires,
    score,
    phase,
    feedback,
    data: d,
  } = s;
  return {
    id,
    mode,
    theme,
    difficulty,
    status,
    stage,
    revision,
    opened,
    pinned,
    hints,
    wrong,
    expires,
    score,
    phase,
    feedback,
    now,
    total: d?.puzzles.length ?? 2,
    chapter: d?.chapter,
    drill: d?.drill,
    links: s.links ?? [],
    draft: s.draft,
    cached: s.cached,
    elapsed:
      s.started === null
        ? 0
        : Math.floor(((s.finished ?? now) - s.started) / 1000),
    hint: hints.includes(stage) ? d?.hints[stage] : undefined,
    game: d
      ? {
          title: d.title,
          brief: d.brief,
          files: d.files,
          puzzle: d.puzzles[stage],
        }
      : undefined,
    hasUI: !!s.ui[stage],
    trace:
      process.env.NODE_ENV === "development" && s.job?.runId
        ? s.job.provider + " / " + s.job.runId
        : undefined,
  };
}
export function report(s: Session): Report {
  check(
    s.data && (s.status === "won" || s.status === "expired"),
    "Finish the mission first.",
    409,
  );
  const d = s.data;
  return {
    answer:
      d.puzzles
        .find((p) => p.kind === "deduction")
        ?.options.find((o) => o.id === d.answer)?.label ?? d.title,
    finding: d.finding,
    decision: s.decision,
    ending: s.ending,
    award: s.award,
    reason: d.reason,
    sources: d.sources,
    chain:
      d.chapter !== undefined || d.drill !== undefined || d.puzzles.length > 2
        ? d.puzzles
            .slice(0, s.stage + (s.status === "won" ? 1 : 0))
            .map((p) => p.kind)
        : d.keys[0].map(
            (id) => d.puzzles[0].options.find((o) => o.id === id)!.label,
          ),
    support: d.keys[d.puzzles.findIndex((p) => p.kind === "deduction")] ?? [],
    submitted: s.submitted,
  };
}
function duration(s: Session) {
  return s.mode === "story"
    ? 900000
    : (s.data?.puzzles.length ?? 2) > 2
      ? 1200000
      : 300000;
}
export function score(s: Session, now: number) {
  return Math.max(
    0,
    1000 -
      75 * s.wrong -
      100 * s.hints.length +
      (s.expires === null
        ? 0
        : Math.floor((Math.max(0, s.expires - now) / duration(s)) * 250)),
  );
}
export function apply(s: Session, c: Command, now: number) {
  const p = c.payload;
  if (expire(s, now)) return;
  if (p.action === "START" && s.status === "playing") return;
  check(
    c.expectedRevision === s.revision,
    "Session updated elsewhere. Review and try again.",
    409,
  );
  check(
    ["ready", "playing", "acquiring"].includes(s.status),
    "Mission closed.",
    409,
  );
  if (p.action === "ABANDON") {
    s.status = "abandoned";
    s.finished = now;
    delete s.lease;
  } else if (p.action === "START") {
    check(
      s.status === "ready" && s.data && s.ui[0],
      "The console is still loading.",
      409,
    );
    s.started = now;
    s.expires = s.difficulty === "standard" ? now + duration(s) : null;
    s.status = "playing";
  } else {
    check(
      s.status === "playing" && s.data && s.ui[s.stage],
      "Console unavailable.",
      409,
    );
    const d = s.data;
    if (p.action === "OPEN_EVIDENCE" || p.action === "PIN_EVIDENCE") {
      check(d.files.some((f) => f.id === p.id));
      const list = p.action === "OPEN_EVIDENCE" ? s.opened : s.pinned;
      if (list.includes(p.id)) return;
      list.push(p.id);
    } else if (p.action === "REQUEST_HINT") {
      if (s.hints.includes(s.stage)) return;
      s.hints.push(s.stage);
    } else if (p.action === "ORGANIZE") {
      check(p.selection.every((id) => s.pinned.includes(id)));
      s.pinned = p.selection;
    } else if (p.action === "SUBMIT_PUZZLE" || p.action === "DRAFT") {
      check(p.stage === s.stage, "Stage changed.", 409);
      const q = d.puzzles[s.stage],
        key = d.keys[s.stage],
        ids = p.selection;
      const final = q.kind === "deduction",
        input = ["tune", "pattern", "cipher"].includes(q.kind);
      const valid = final ? d.files : q.options;
      check(
        ids.length <= q.count &&
          ids.every((id) => valid.some((o) => o.id === id)),
      );
      check(!p.answer || (final && q.options.some((o) => o.id === p.answer)));
      check(!p.code || input);
      s.draft = { selection: ids, answer: p.answer, code: p.code };
      if (p.action === "SUBMIT_PUZZLE") {
        check(
          ids.length === q.count &&
            (!final || p.answer) &&
            (!input || p.code?.length === q.size),
          "Complete the instrument first.",
        );
        if (q.kind === "graph")
          check(
            ids.every((id) => s.opened.includes(id)),
            "Inspect both files first.",
          );
        if (final) s.submitted = ids;
        const order = ["sort", "sequence", "route"].includes(q.kind);
        const matches = input
          ? p.code === key[0]
          : q.kind === "decision" ||
            ids.every((id, i) => (order ? key[i] === id : key.includes(id)));
        if (!matches || (final && p.answer !== d.answer)) {
          s.wrong++;
          s.feedback = {
            graph:
              "That pair does not prove the relationship. Compare the two records.",
            tune: "Carrier missed. Check the offset and units.",
            pattern: "Sequence mismatch. Check the interval or repetition.",
            cipher: "Read each symbol from left to right using the key.",
            sequence: "Check the order of the fragments.",
            sort: "Check the dates in each file. Start with the earliest.",
            route: "Route rejected. Check direction, closures and stops.",
            deduction: "Recheck both the target and its two supporting files.",
            classify:
              "These files don’t all fit the brief. Compare their details.",
            decision: "Review your choice.",
          }[q.kind];
        } else {
          delete s.draft;
          if (q.kind === "graph") (s.links ??= []).push(ids);
          if (q.kind === "decision") {
            s.decision = q.options.find((o) => o.id === ids[0])!.label;
            s.ending = d.endingMap?.[ids[0]];
          }
          if (s.stage + 1 < d.puzzles.length) {
            s.stage++;
            s.attempts[s.stage] ??= 0;
            s.feedback =
              q.kind === "graph"
                ? "Evidence link confirmed"
                : "Reconstruction verified";
            s.phase = "console";
          } else {
            s.status = "won";
            s.score = score(s, now);
            s.finished = now;
            s.feedback = "";
          }
        }
      }
    }
  }
  s.revision++;
}
