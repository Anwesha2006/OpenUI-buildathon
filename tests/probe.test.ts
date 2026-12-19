import { it, expect } from "vitest";
import { createParser } from "@openuidev/lang-core";
import { schemaLibrary } from "../src/lib/library";
import { savedLayout } from "../src/lib/server/composition";
import { fixture } from "../src/lib/server/fixtures";
it("keeps all components in the generated SDK schema", () => {
  const d = fixture("Lost Places");
  const raw = savedLayout({ ...d, puzzle: d.puzzles[0] });
  expect(
    createParser(schemaLibrary.toJSONSchema()).parse(raw).meta.errors,
  ).toEqual([]);
  expect(Object.keys(schemaLibrary.components)).toHaveLength(18);
});
