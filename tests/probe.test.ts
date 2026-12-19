import { it, expect } from "vitest";
import { createParser } from "@openuidev/lang-core";
import { schemaLibrary } from "../src/lib/library";
import { savedLayout, validateUI, variants } from "../src/lib/server/composition";
import { fixture } from "../src/lib/server/fixtures";
it("keeps all components in the generated SDK schema", () => {
  const d = fixture("Lost Places");
  const raw = savedLayout({ ...d, puzzle: d.puzzles[0] });
  expect(
    createParser(schemaLibrary.toJSONSchema()).parse(raw).meta.errors,
  ).toEqual([]);
  expect(Object.keys(schemaLibrary.components)).toHaveLength(18);
});
it("validates all ConsoleStack layout variants and reordered blocks", () => {
  const d = fixture("Lost Places");
  const stage = { ...d, puzzle: d.puzzles[0] };
  for (const variant of variants) {
    const raw = savedLayout(stage, variant);
    expect(validateUI(raw, stage)).toBe(raw);
  }
  const reordered = savedLayout(stage, "evidence-right").replace(
    /^root = .*$/m,
    'root = ConsoleStack([files, puzzle, hint, status, prompt], "evidence-right")',
  );
  expect(validateUI(reordered, stage)).toBe(reordered);
});
