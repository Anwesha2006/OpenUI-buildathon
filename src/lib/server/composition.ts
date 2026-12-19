import "server-only";
import { createParser, type ElementNode } from "@openuidev/lang-core";
import { schemaLibrary } from "../library";
import { check, type Stage } from "../contracts";
const parser = createParser(schemaLibrary.toJSONSchema());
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
export function savedLayout(game: Stage) {
  const ids = game.files.map((f) => f.id);
  const kind = game.puzzle.kind;
  return [
    "root = ConsoleStack([prompt, files, status, puzzle, hint])",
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
      /^root=ConsoleStack\(\[(?:prompt|files|status|puzzle|hint)(?:,(?:prompt|files|status|puzzle|hint)){4}\]\)$/.test(
        clean,
      ),
    );
  if (clean.startsWith("files=EvidenceList(["))
    return check(
      /^files=EvidenceList\(\[e[1-5](?:,e[1-5]){2,4}\]\)$/.test(clean),
    );
  if (clean.startsWith("puzzle="))
    return check(
      ["rows", game.puzzle.kind === "sort" ? "timeline" : "grid"].some(
        (l) =>
          clean === "puzzle=" + puzzleName[game.puzzle.kind] + '("' + l + '")',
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
    blocks?.[0]?.typeName === "MissionPrompt" &&
      blocks?.[4]?.typeName === "HintControl",
  );
  check(
    new Set(blocks.map((b) => b.typeName)).size === 5 &&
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
