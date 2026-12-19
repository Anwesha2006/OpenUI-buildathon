import "server-only";
import { createParser, type ElementNode } from "@openuidev/lang-core";
import { schemaLibrary } from "../library";
import { check, type Stage } from "../contracts";
const parser = createParser(schemaLibrary.toJSONSchema());
export const variants = [
  "split",
  "evidence-right",
  "briefing-top",
  "stacked",
] as const;
export type LayoutVariant = (typeof variants)[number];
const puzzleName = {
  graph: "EvidenceGraph",
  tune: "SignalAnalyzer",
  sequence: "FragmentRack",
  cipher: "CipherPuzzle",
  pattern: "PatternMatch",
  route: "RoutePanel",
  decision: "DecisionControl",
  sort: "SortPuzzle",
  classify: "ClassifyPuzzle",
  deduction: "DeductionPuzzle",
};
const defaultVariant: Record<Stage["puzzle"]["kind"], LayoutVariant> = {
  classify: "split",
  sort: "briefing-top",
  deduction: "evidence-right",
  graph: "split",
  tune: "briefing-top",
  sequence: "stacked",
  cipher: "evidence-right",
  pattern: "stacked",
  route: "briefing-top",
  decision: "stacked",
};
export function savedLayout(game: Stage, variant?: LayoutVariant) {
  const ids = game.files.map((f) => f.id);
  const kind = game.puzzle.kind;
  const chosen = variant ?? defaultVariant[kind];
  const order =
    chosen === "briefing-top"
      ? "[prompt, status, puzzle, files, hint]"
      : chosen === "stacked"
        ? "[prompt, files, puzzle, status, hint]"
        : "[prompt, files, status, puzzle, hint]";
  return [
    "root = ConsoleStack(" +
      order +
      (variant ? ', "' + chosen + '"' : "") +
      ")",
    "prompt = MissionPrompt()",
    "files = EvidenceList([" + ids.join(", ") + "])",
    ...ids.flatMap((id) => [
      id + ' = EvidenceCard("' + id + '", link' + id + ")",
      "link" + id + ' = SourceLink("' + id + '")',
    ]),
    kind === "deduction"
      ? "status = MissionDebrief()"
      : "status = StatusMessage()",
    "puzzle = " +
      puzzleName[kind] +
      '("' +
      (kind === "sort" ? "timeline" : kind === "classify" ? "grid" : "rows") +
      '")',
    "hint = HintControl()",
  ].join("\n");
}
// Accept only closed component statements. Never forward expressions or action language.
export function safeLine(line: string, game: Stage) {
  const clean = line.replace(/[ \t]/g, "");
  check(
    line.length <= 200 &&
      !/["][^"]*\s[^"]*["]/.test(line) &&
      !/[\r\n]/.test(line),
  );
  const choices = savedLayout(game)
    .split("\n")
    .map((x) => x.replace(/ /g, ""));
  if (clean.startsWith("root=ConsoleStack(["))
    return check(
      /^root=ConsoleStack\(\[(?:prompt|files|status|puzzle|hint)(?:,(?:prompt|files|status|puzzle|hint)){4}\](?:,"(?:split|evidence-right|briefing-top|stacked)")?\)$/.test(
        clean,
      ),
    );
  if (clean.startsWith("files=EvidenceList(["))
    return check(
      /^files=EvidenceList\(\[e[1-5](?:,e[1-5]){1,4}\]\)$/.test(clean),
    );
  if (clean.startsWith("puzzle="))
    return check(
      ["rows", "grid", "timeline"]
        .filter((l) => l !== "timeline" || game.puzzle.kind === "sort")
        .some(
          (l) =>
            clean ===
            "puzzle=" + puzzleName[game.puzzle.kind] + '("' + l + '")',
        ),
    );
  check(choices.includes(clean));
}
export function validateUI(raw: string, game: Stage) {
  const lines = raw
    .trim()
    .split(/\r?\n/)
    .filter((x) => x.trim());
  const n = 6 + game.files.length * 2;
  check(
    raw.length <= 3000 &&
      lines.length === n &&
      lines[0].trim().startsWith("root") &&
      new Set(lines.map((x) => x.split("=")[0].trim())).size === n,
  );
  lines.forEach((l) => safeLine(l, game));
  const { root, meta } = parser.parse(raw);
  check(
    root?.typeName === "ConsoleStack" &&
      !meta.incomplete &&
      !meta.errors?.length &&
      !meta.unresolved.length &&
      !meta.orphaned.length,
  );
  const blocks = root.props.blocks as ElementNode[];
  check(
    blocks?.length === 5 &&
      new Set(blocks.map((b) => b.typeName)).size === 5 &&
      blocks.some((b) => b.typeName === "MissionPrompt") &&
      blocks.some((b) => b.typeName === "HintControl") &&
      blocks.some((b) => b.typeName === puzzleName[game.puzzle.kind]),
  );
  const cards = blocks.find((b) => b.typeName === "EvidenceList")?.props
    .cards as ElementNode[];
  check(
    cards?.length === game.files.length &&
      game.files.every((f) =>
        cards.some(
          (c) =>
            c.props.file === f.id &&
            (c.props.link as ElementNode)?.props.file === f.id,
        ),
      ),
  );
  return raw;
}
