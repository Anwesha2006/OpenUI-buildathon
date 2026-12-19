import { it, expect, describe } from "vitest";
import {
  newGame,
  view,
  apply,
  report,
  expire,
  score,
  type Session,
} from "../src/lib/server/game";
import { fixture } from "../src/lib/server/fixtures";
import { themes, command, type Intent } from "../src/lib/contracts";
import { savedLayout, validateUI } from "../src/lib/server/composition";
export function game(
  theme: (typeof themes)[number] = themes[0],
  relaxed = false,
) {
  return newGame(
    {
      theme,
      mode: "practice",
      difficulty: relaxed ? "relaxed" : "standard",
      requestId: crypto.randomUUID(),
    },
    fixture(theme),
  );
}
function send(s: Session, payload: Intent, t = 100) {
  apply(
    s,
    command.parse({
      payload,
      requestId: crypto.randomUUID(),
      expectedRevision: s.revision,
    }),
    t,
  );
}
describe.each(themes)("%s", (theme) => {
  it("uses a valid parsed library, protects both stages and freezes the score", () => {
    const s = game(theme);
    expect(() => report(s)).toThrow();
    expect(() => send(s, { action: "START" })).toThrow();
    const d = s.data!;
    for (const stage of [0, 1] as const) {
      const g = view(s).game!;
      const raw = savedLayout(g);
      s.ui[stage] = validateUI(raw, g);
      expect(() =>
        validateUI(raw.replace("HintControl()", '@OpenUrl("bad")'), g),
      ).toThrow();
      if (!stage) send(s, { action: "START" });
      send(s, { action: "REQUEST_HINT" });
      send(s, { action: "REQUEST_HINT" });
      expect(s.hints.length).toBe(stage + 1);
      send(s, {
        action: "SUBMIT_PUZZLE",
        stage,
        selection: d.keys[stage],
        answer: stage ? d.answer : undefined,
      });
    }
    expect(s.score).toBe(1050);
    expect(report(s).answer).toBeTruthy();
    expect(() => send(s, { action: "REQUEST_HINT" })).toThrow();
  });
});
it("never restarts and expires at the boundary", () => {
  const s = game();
  s.ui = ["valid"];
  send(s, { action: "START" });
  send(s, { action: "START" }, 4000);
  expect(expire(s, 300099)).toBe(false);
  expect(expire(s, 300100)).toBe(true);
  expect(s.score).toBeNull();
});
it("rejects invalid choices and projects no keys", () => {
  const s = game(undefined, true);
  s.ui = ["valid"];
  send(s, { action: "START" });
  expect(expire(s, 1e10)).toBe(false);
  expect(score(s, 800)).toBe(1000);
  for (const selection of [
    ["e1", "e1"],
    ["e1", "e9"],
  ])
    expect(() =>
      send(s, { action: "SUBMIT_PUZZLE", stage: 0, selection }),
    ).toThrow();
  expect(() =>
    send(s, { action: "SUBMIT_PUZZLE", stage: 1, selection: ["e1", "e2"] }),
  ).toThrow();
  expect(JSON.stringify(view(s))).not.toMatch(
    /"answer"|"keys"|"reason"|"sources"|Rapa Nui/,
  );
  send(s, { action: "SUBMIT_PUZZLE", stage: 0, selection: ["e2", "e1"] });
  expect(score(s, 1e10)).toBe(925);
});
it("rejects wrong order, accepts an unordered set and penalizes incorrect support", () => {
  const s = game();
  s.status = "playing";
  s.ui = ["a", "b"];
  send(s, { action: "SUBMIT_PUZZLE", stage: 0, selection: ["e3", "e1"] });
  expect(s.stage).toBe(1);
  send(s, {
    action: "SUBMIT_PUZZLE",
    stage: 1,
    selection: ["e2", "e4"],
    answer: s.data!.answer,
  });
  expect(s.wrong).toBe(1);
  expect(s.status).toBe("playing");
  const other = game("Science Archive");
  other.status = "playing";
  other.ui = ["a"];
  send(other, {
    action: "SUBMIT_PUZZLE",
    stage: 0,
    selection: [...other.data!.keys[0]].reverse(),
  });
  expect(other.stage).toBe(0);
  expect(other.wrong).toBe(1);
});
it("applies time bonuses only for remaining server time and floors the score at zero", () => {
  const s = game();
  s.expires = 300000;
  expect(score(s, 150000)).toBe(1125);
  expect(score(s, 299999)).toBe(1000);
  s.wrong = 40;
  expect(score(s, 200)).toBe(0);
});

describe.each(themes)("Guided leads for %s", (theme) => {
  it("keeps the missing record private until the carrier is verified", () => {
    const d = fixture(theme);
    const s = newGame(
      {
        mode: "practice",
        theme,
        difficulty: "relaxed",
        requestId: crypto.randomUUID(),
        lead: "carrier",
      },
      d,
    );
    const [first, hidden] = d.keys[1];
    const stage = view(s).game!;
    expect(stage.files.some((f) => f.id === hidden)).toBe(false);
    s.ui[0] = validateUI(savedLayout(stage), stage);
    send(s, { action: "START" });
    expect(() => send(s, { action: "OPEN_EVIDENCE", id: hidden })).toThrow();
    const submit = {
      action: "SUBMIT_PUZZLE" as const,
      stage: 0,
      selection: [],
      code: s.data!.keys[0][0],
    };
    send(s, submit);
    expect(s.stage).toBe(0);
    send(s, { action: "OPEN_EVIDENCE", id: first });
    send(s, { ...submit, code: "000" });
    expect(view(s).game!.files).toHaveLength(d.files.length - 1);
    send(s, submit);
    expect(view(s).game!.files).toEqual(d.files);
    expect(s.draft?.selection).toEqual([first]);
    expect(s.stage).toBe(1);
  });
  it("rejects a mismatched pair and carries only verified links forward", () => {
    const d = fixture(theme);
    const s = newGame(
      {
        mode: "practice",
        theme,
        difficulty: "relaxed",
        requestId: crypto.randomUUID(),
        lead: "records",
      },
      d,
    );
    const stage = view(s).game!;
    s.ui[0] = validateUI(savedLayout(stage), stage);
    send(s, { action: "START" });
    const submit = {
      action: "SUBMIT_PUZZLE" as const,
      stage: 0,
      selection: d.keys[1],
    };
    expect(() => send(s, submit)).toThrow();
    for (const f of d.files) send(s, { action: "OPEN_EVIDENCE", id: f.id });
    send(s, {
      ...submit,
      selection: [
        d.keys[1][0],
        d.files.find((f) => !d.keys[1].includes(f.id))!.id,
      ],
    });
    expect(s.feedback).toContain(d.markers![1]);
    expect(s.links).toBeUndefined();
    send(s, submit);
    expect(s.links).toEqual([d.keys[1]]);
    expect(s.draft?.selection).toEqual(d.keys[1]);
  });
});
