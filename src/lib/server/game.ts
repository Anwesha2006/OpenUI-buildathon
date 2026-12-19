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
  markers?: string[];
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
  compileAttempts?: number;
  runId?: string;
  started?: number;
  polls?: number;
  sources?: Source[];
  actual?: number;
  day?: string;
};
export type Session = Pick<Setup, "mode" | "theme" | "difficulty" | "lead"> & {
  id: string;
  revision: number;
  stage: number;
  links?: string[][];
  note?: string;
  rejected?: string[];
  decision?: string;
  ending?: string;
  award?: Report["award"];
  fallbackStages?: number[];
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
// Both leads use the same grounded proof pair. Only the receiver loses a file.
export function guidedCase(
  d: CaseData,
  lead: NonNullable<Setup["lead"]>,
): CaseData {
  const [first, second] = d.markers!;
  const record = d.files.find((f) => f.id === d.keys[1][0])!;
  const carrier = lead === "carrier";
  const base = randomInt(312, 390);
  const frequency = base + (record.summary.match(/[a-z]/gi)?.length ?? 0);
  return {
    ...d,
    puzzles: [
      carrier
        ? {
            kind: "tune",
            count: 0,
            size: 3,
            options: [],
            prompt:
              "A file is missing. Inspect the record containing “" +
              first +
              "” to recover it.",
            legend:
              "Set the carrier to " +
              base +
              " kHz plus the A–Z count printed in that record.",
          }
        : {
            kind: "graph",
            count: 2,
            options: d.files.map(({ id, title }) => ({ id, label: title })),
            prompt:
              "Two records survived the cut. Link the files containing “" +
              first +
              "” and “" +
              second +
              "”.",
          },
      d.puzzles[1],
    ],
    keys: [carrier ? [String(frequency)] : d.keys[1], d.keys[1]],
    hints: [
      carrier
        ? "Read the telemetry under " +
          record.title +
          ". Add that number to " +
          base +
          "."
        : "Find one phrase per file. Open both before linking them.",
      d.hints[1],
    ],
  };
}
function availableFiles(s: Session, d: CaseData) {
  return s.lead === "carrier" && s.stage === 0
    ? d.files.filter((f) => f.id !== d.keys[1][1])
    : d.files;
}
export function newGame(
  { theme, mode, difficulty, lead, replay }: Setup,
  data?: CaseData,
): Session {
  return {
    theme,
    lead,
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
    data: data && lead && !replay ? guidedCase(data, lead) : data,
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
    images: d
      ? Object.fromEntries(
          availableFiles(s, d).flatMap((f) => {
            const url = d.sources.find((t) => t.id === f.sourceId)?.imageUrl;
            return url && opened.includes(f.id) ? [[f.id, url]] : [];
          }),
        )
      : undefined,
    publishers: d
      ? Object.fromEntries(
          availableFiles(s, d).flatMap((f) => {
            const source =
              opened.includes(f.id) &&
              d.sources.find((t) => t.id === f.sourceId);
            return source && URL.canParse(source.url)
              ? [[f.id, new URL(source.url).hostname]]
              : [];
          }),
        )
      : undefined,
    note: s.note,
    rejected: s.rejected,
    reception:
      d?.puzzles[stage].kind === "tune"
        ? Math.max(
            8,
            95 -
              10 *
                Math.floor(
                  Math.abs(
                    Number(s.draft?.code || 350) - Number(d.keys[stage][0]),
                  ) / 8,
                ),
          )
        : undefined,
    draft: s.draft,
    lead: s.lead,
    fallback: s.fallbackStages?.includes(stage),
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
          files: availableFiles(s, d),
          puzzle: d.puzzles[stage],
        }
      : undefined,
    hasUI: !!s.ui[stage],
    trace:
      s.job?.sources && s.job.runId
        ? s.job.provider + s.job.endpoint + " · " + s.job.runId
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
      s.lead ||
      d.chapter !== undefined ||
      d.drill !== undefined ||
      d.puzzles.length > 2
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
    if (p.action === "SAVE_NOTE") {
      s.note = p.text;
    } else if (p.action === "OPEN_EVIDENCE" || p.action === "PIN_EVIDENCE") {
      check(availableFiles(s, d).some((f) => f.id === p.id));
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
        if (
          s.lead === "carrier" &&
          q.kind === "tune" &&
          !s.opened.includes(d.keys[1][0])
        ) {
          s.feedback =
            "Inspect the matching record in Evidence before locking the carrier.";
          s.revision++;
          return;
        }
        if (final && s.lead)
          check(
            ids.every((id) => s.opened.includes(id)),
            "Inspect the attached files before transmitting.",
          );
        if (final) s.submitted = ids;
        const order = ["sort", "sequence", "route"].includes(q.kind);
        const matches = input
          ? p.code === key[0]
          : q.kind === "decision" ||
            ids.every((id, i) => (order ? key[i] === id : key.includes(id)));
        if (!matches || (final && p.answer !== d.answer)) {
          s.wrong++;
          if (q.kind === "graph") s.rejected = ids;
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
          if (s.lead === "records" && q.kind === "graph") {
            const missing = d.markers!.filter((_, i) => !ids.includes(key[i]));
            s.feedback =
              "Link rejected · No match for " +
              missing.map((word) => "“" + word + "”").join(" or ") +
              ".";
          }
        } else {
          delete s.draft;
          delete s.rejected;
          if (q.kind === "graph") (s.links ??= []).push(ids);
          if (q.kind === "decision") {
            s.decision = q.options.find((o) => o.id === ids[0])!.label;
            s.ending = d.endingMap?.[ids[0]];
          }
          if (s.stage + 1 < d.puzzles.length) {
            s.stage++;
            s.attempts[s.stage] ??= 0;
            s.feedback =
              q.kind === "tune"
                ? "Carrier locked · Signal verified"
                : q.kind === "graph"
                  ? "Evidence link confirmed"
                  : "Reconstruction verified";
            if (s.lead) {
              const carrier = s.lead === "carrier";
              const recovered = d.files.find((f) => f.id === d.keys[1][1])!;
              s.draft = { selection: carrier ? [d.keys[1][0]] : ids };
              s.feedback = carrier
                ? "Carrier locked · Recovered " +
                  recovered.title +
                  ". Inspect it and attach it to your transmission."
                : "Evidence link confirmed · Both records attached. Identify the target.";
              s.decision = carrier
                ? "Carrier trace · " + p.code + " kHz"
                : "Archive trace · Two records linked";
              s.ending = carrier
                ? "The missing record is back on the tape."
                : "The archive now carries both signatures.";
            }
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
