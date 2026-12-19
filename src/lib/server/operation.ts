import "server-only";
import { type CaseData, shuffle } from "./game";
import { check, type PublicPuzzle } from "../contracts";
import { randomInt } from "node:crypto";
type Step = [PublicPuzzle, string[], string];
export function expand(d: CaseData): CaseData {
  const [first, last] = d.puzzles,
    [a, b] = d.keys[1].map((id) => d.files.find((f) => f.id === id)!);
  const steps: Step[] = [[first, d.keys[0], d.hints[0]]];
  const file = d.files.find((f) => f.id !== a.id && f.id !== b.id)!;
  const words = file.summary.trim().split(/\s+/);
  const pieces = [0, 1, 2].map((i) =>
    words
      .slice(
        Math.floor((words.length * i) / 3),
        Math.floor((words.length * (i + 1)) / 3),
      )
      .join(" "),
  );
  check(
    words.length >= 3 && new Set(pieces).size === 3,
    "No distinct fragments.",
  );
  const labels = shuffle(pieces);
  if (labels[0] === pieces[0] && labels[1] === pieces[1]) labels.reverse();
  const base = randomInt(312, 390);
  const tokens = last.prompt.match(/“[^”]+”/g)!;
  check(tokens?.length === 2, "No distinctive markers.");
  const tuning: Step = [
    {
      kind: "tune",
      count: 0,
      size: 3,
      options: [],
      prompt:
        "Recover the carrier for the record containing " + tokens[0] + ".",
      legend:
        "Base " +
        base +
        " kHz + the letter count of that excerpt. Inspect files for telemetry.",
    },
    [String(base + (a.summary.match(/[a-z]/gi)?.length ?? 0))],
    "Use the A–Z count printed under the matching excerpt.",
  ];
  const fragments: Step = [
    {
      kind: "sequence",
      count: 3,
      prompt:
        "Reassemble the auxiliary record in its original wording. Compare it with the other transmissions.",
      options: labels.map((label, i) => ({ id: "n" + i, label })),
    },
    pieces.map((p) => "n" + labels.indexOf(p)),
    "Inspect " + file.title + " and trace the phrase across the breaks.",
  ];
  steps.push(
    ...(first.kind === "sort" ? [fragments, tuning] : [tuning, fragments]),
  );
  if (d.files.length > 3 || first.kind === "sort") {
    const term = b.summary
      .match(/[a-zA-Z]{4,}/)?.[0]
      .toUpperCase()
      .slice(0, 4);
    if (term) {
      const letters = shuffle([...new Set(term)]);
      steps.push([
        {
          kind: "cipher",
          count: 0,
          size: 4,
          prompt:
            "Recover the first four letters of the first word with at least four letters in " +
            b.title +
            ". Enter its numeric tag.",
          legend: letters.map((l, i) => l + " → " + (i + 1)).join(" · "),
          options: [],
        },
        [[...term].map((l) => letters.indexOf(l) + 1).join("")],
        "Read the first uninterrupted group of at least four A–Z letters. Use the key above.",
      ]);
    }
  }
  steps.push(
    [
      {
        kind: "graph",
        options: d.files.map(({ id, title }) => ({ id, label: title })),
        count: 2,
        prompt:
          "Link the two source records that mention " +
          tokens.join(" and ") +
          ". Inspect both to confirm provenance.",
      },
      d.keys[1],
      "One phrase per file. Look for two different source records.",
    ],
    [last, d.keys[1], d.hints[1]],
  );
  return {
    ...d,
    puzzles: steps.map((t) => t[0]),
    keys: steps.map((t) => t[1]),
    hints: steps.map((t) => t[2]),
  };
}
