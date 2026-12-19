import "server-only";
import { drills } from "../agency";
import { type PublicPuzzle, type Choice } from "../contracts";
import { shuffle, type CaseData } from "./game";
export const catalogue = [
  [
    "Dead air",
    0,
    "Sol hands you the night shift at Signal Room. At 02:17 a district missing from every city map asks for a train.",
  ],
  [
    "The idle furnace",
    1,
    "Ivo swears the steelworks went cold years ago. Something under the floor still draws enough current for a station.",
  ],
  [
    "Last departure",
    3,
    "Ren finds a ticket punched tomorrow. Get inside the closed platform before the city clock rolls back.",
  ],
  [
    "The paper city",
    2,
    "Kit is selling paper tickets in a city that forgot paper. Two incompatible receipts bear the same seal.",
  ],
  [
    "Names in rain",
    4,
    "Umi kept the original manifest. A hundred identical eviction notices arrived before anyone ordered them.",
  ],
  [
    "Whose voice?",
    5,
    "A voice assembled from old platform announcements calls itself the Choir. It knows who erased the sixth district.",
  ],
  [
    "Black start",
    1,
    "Ivo can spare one generator. Restore the line without waking the demolition crew.",
  ],
  [
    "The witness loop",
    4,
    "Umi brings two copies of the last minute before the evacuation. Find the edit that made an entire district disappear.",
  ],
  [
    "A city remembered",
    0,
    "Sol puts the transmitter in your hands. The evacuation order repeats at dawn. Prove what happened and decide who keeps the record.",
  ],
].map(([title, district, intro]) => ({
  title: String(title),
  district: Number(district),
  intro: String(intro),
}));
type Step = [PublicPuzzle, string[], string];
const opts = (labels: string[]) =>
  labels.map((label, i) => ({ label, id: "n" + i }));
const keypad = (
  kind: "tune" | "pattern" | "cipher",
  prompt: string,
  key: string,
  legend: string,
  hint: string,
): Step => [
  { kind, prompt, count: 0, options: [], size: key.length, legend },
  [key],
  hint,
];
const seq = (prompt: string, labels: string[], hint: string): Step => {
  const items = opts(labels);
  let options = shuffle(items);
  if (options.every((v, i) => v.id === items[i].id))
    options = options.reverse();
  // Renumber after shuffling so the order cannot be inferred from public IDs.
  const key = items.map((o) => "n" + options.indexOf(o));
  return [
    {
      kind: "sequence",
      prompt,
      count: items.length,
      options: opts(options.map((o) => o.label)),
    },
    key,
    hint,
  ];
};
const pair = (prompt: string, a: number, b: number, hint: string): Step => [
  { kind: "graph", prompt, options: [], count: 2 },
  ["e" + a, "e" + b],
  hint,
];
const sort = (prompt: string, key: number[], hint: string): Step => [
  { kind: "sort", prompt, options: [], count: key.length },
  key.map((i) => "e" + i),
  hint,
];
const choose = (prompt: string, choices: string[]): Step => [
  { kind: "decision", prompt, count: 1, options: opts(choices) },
  [],
  "This choice stays in your case file. Neither option costs points.",
];
const route = (
  prompt: string,
  labels: string[],
  edges: string[],
  key: number[],
  hint: string,
): Step => [
  { kind: "route", prompt, count: key.length, options: opts(labels), edges },
  key.map((i) => "n" + i),
  hint,
];
const final = (
  prompt: string,
  choices: string[],
  support: number[],
  hint: string,
): Step => [
  { kind: "deduction", prompt, count: 2, options: opts(shuffle(choices)) },
  support.map((i) => "e" + i),
  hint,
];
export function story(
  chapter: number,
  cycle = 1,
  flags: string[] = [],
  findings: string[] = [],
): CaseData {
  const { title, intro } = catalogue[chapter];
  const protect = flags.some((x) => x.startsWith("Shelter")),
    trust = flags.some((x) => x.startsWith("Trust"));
  let records: string[][] = [],
    steps: Step[] = [],
    finding = "",
    answer = "",
    endingMap: Record<string, string> | undefined;
  switch (chapter) {
    case 0:
      records = [
        [
          "Night dial",
          "Base carrier 410 kHz. Night shift adds 27 kHz. Day shift adds 14.",
        ],
        [
          "Platform tape",
          "Operator protocol • destination / platform / time. The station clock stopped at 02:17.",
        ],
        [
          "Training memo",
          "Open each file in Evidence. Pin a useful record to keep it in Notes. Use the dial or arrow keys, then lock the carrier.",
        ],
      ];
      steps = [
        keypad(
          "tune",
          "Inspect Night dial. Tune to the night carrier.",
          "437",
          "300–699 kHz · Add the night offset to the base.",
          "Move 27 clicks above 410.",
        ),
        seq(
          "Recover the announcement in operator protocol order.",
          ["To Lowwater", "from platform six", "at 02:17"],
          "Check the format on Platform tape.",
        ),
        pair(
          "Connect the record that sets the receiver to the one that supplies the time.",
          1,
          2,
          "The memo is just training. Inspect both original records.",
        ),
      ];
      finding =
        "At 02:17 the Lowwater line requested a train on the agency’s night carrier.";
      break;
    case 1:
      records = [
        [
          "Shutdown decree",
          "Foundry 6 drew zero current after midnight, according to City Works.",
        ],
        [
          "Cooling loop",
          "The coolant pump runs on an independent battery until 04:00.",
        ],
        [
          "Meter ribbon",
          "At 02:16 Foundry 6 drew 18 MW from the grid. Each pulse doubles. Read two more pulses.",
        ],
        ["Substation", "The pumps cannot draw grid power. The rail motor can."],
      ];
      steps = [
        pair(
          "Find two records that cannot both be true about grid power.",
          1,
          3,
          "Compare the shutdown claim with the metered draw.",
        ),
        keypad(
          "pattern",
          "Enter the next two pulses as one four-digit key.",
          "3672",
          "18 MW → __ → __ · Start from the meter reading.",
          "Double 18, then double the result. Join both numbers.",
        ),
        final(
          "Which load woke up? Attach the reading and the circuit specification.",
          ["Rail motor", "Coolant pump", "Neither"],
          [3, 4],
          "One load cannot use the grid.",
        ),
      ];
      answer = "Rail motor";
      finding =
        "A rail motor woke at 02:16, one minute before the call. Someone prepared the line.";
      break;
    case 2:
      records = [
        ["Empty cab", "02:18 · A driverless train leaves the platform."],
        ["Turnstile", "02:15 · A maintenance badge opens the gate."],
        [
          "Dispatch clock",
          "02:17 · An independent receiver logs a request for a train.",
        ],
        [
          "Motor",
          "02:16 · The motor comes online. The gate badge reads circle, wave, fork, circle.",
        ],
      ];
      steps = [
        sort(
          "Rebuild the night in time order.",
          [2, 4, 3, 1],
          "Start with the gate. Insert the missing minute before departure.",
        ),
        [
          {
            kind: "classify",
            count: 1,
            options: [],
            prompt:
              "The official roll lists 02:15, 02:16 and 02:18. Find the event missing from that roll.",
          },
          ["e3"],
          "Check the minute between startup and departure.",
        ],
        keypad(
          "cipher",
          "Translate the badge symbols in the Motor log.",
          "TIDE",
          "○ circle → T or E at the last position · ≈ wave → I · Y fork → D",
          "The first circle is T. The last is E.",
        ),
        route(
          "Route the train from Gate to Vault. Skip the flooded tunnel.",
          ["Gate", "Tunnel", "Dock", "Vault", "Lift"],
          ["0-1", "1-3", "0-4", "4-2", "2-3"],
          [0, 4, 2, 3],
          "Use the lift to reach the dry dock.",
        ),
      ];
      finding =
        "The driverless train carried a TIDE maintenance badge into the municipal vault.";
      break;
    case 3:
      records = [
        [
          "Red ledger",
          "Seal 91 · Kit sold the final Lowwater ticket at 01:54. It was never returned.",
        ],
        [
          "Blue receipt",
          "Seal 91 · All Lowwater tickets were pulped by 01:30. None survived.",
        ],
        ["Carbon copy", "Seal 19 · Paper from last winter was recycled."],
        [
          "Key strip",
          "Kit marks authentic receipts in cycles of three symbols.",
        ],
      ];
      steps = [
        keypad(
          "pattern",
          "Complete the three missing characters on Kit’s seal.",
          "CAB",
          "A B C  A B C  A B _ _ _",
          "Continue in groups of ABC.",
        ),
        pair(
          "Connect the contradictory statements carrying the same seal.",
          1,
          2,
          "Check both the seal and the claim of destruction.",
        ),
        choose(
          "Kit can testify, but a public hearing will expose the courier’s route.",
          [
            "Shelter Kit · keep the route hidden",
            "Publish the receipts · secure public witnesses",
          ],
        ),
      ];
      finding =
        "A forged destruction receipt concealed the last ticket. The seal belongs to TIDE.";
      break;
    case 4:
      records = [
        [
          "Print spool",
          "03:04 · The notices print. The header reads 6 / 2 / 9.",
        ],
        ["Approval", "03:07 · Council approves a trial evacuation only."],
        [
          protect ? "Kit’s tracing" : "Witness register",
          protect
            ? "03:01 · Kit traces the draft to a simulation terminal. Private lift C is clear."
            : "03:01 · Witnesses saw a simulation begin. Court entrance B is open.",
        ],
        [
          "Archive clock",
          "03:06 · The trial becomes a binding order before approval.",
        ],
      ];
      steps = [
        route(
          protect
            ? "Follow Kit from Street to Index through private lift C."
            : "Follow the witnesses from Street to Index through court B.",
          ["Street", "Court B", "Lift C", "Index"],
          ["0-1", "0-2", "1-3", "2-3"],
          [0, protect ? 2 : 1, 3],
          "Use the entrance named in the earliest file.",
        ),
        sort(
          "Arrange the simulation, notices, binding order and approval.",
          [3, 1, 4, 2],
          "The printer ran before the order became binding.",
        ),
        keypad(
          "cipher",
          "Read the notice header using Umi’s index.",
          "SIM",
          "2 → I · 4 → T · 6 → S · 9 → M",
          "Translate the three digits in Print spool.",
        ),
      ];
      finding =
        "The council approved only a trial. TIDE turned simulation notices into real evictions before the vote.";
      break;
    case 5:
      records = [
        [
          "Choir tone",
          "Carrier equals the notice time 03:04 read as 304 plus 88.",
        ],
        [
          "Public line",
          "The public copy ends with the word VACATE. It omits the instruction that follows.",
        ],
        [
          "Master tape",
          "The original reads VACATE / FOR DRILL / RETURN AT DAWN.",
        ],
        ["Cross talk", "A market stall broadcasts on 388 kHz."],
      ];
      steps = [
        keypad(
          "tune",
          "Find the Choir’s private broadcast.",
          "392",
          "Use Choir tone. Ignore market interference.",
          "Add 88 to 304.",
        ),
        seq(
          "Restore the complete warning from the uncut tape.",
          ["Vacate", "for drill", "return at dawn"],
          "The public copy dropped the condition and return time.",
        ),
        choose(
          "The Choir offers to carry the master tape. Choose who holds the only copy.",
          [
            "Trust the Choir · distribute to relays",
            "Keep agency custody · seal the vault",
          ],
        ),
      ];
      finding =
        "The return instruction was cut from the public warning. The Choir kept an unedited copy.";
      break;
    case 6:
      records = [
        [
          "Grid table",
          "The emergency circuit starts at Cell and must pass the regulator before any load.",
        ],
        [
          "Breakers",
          "If the tape is distributed, feed East. If sealed, feed West. Finish at Rail.",
        ],
        [
          "Custody",
          trust
            ? "The Choir has distributed the recording."
            : "Signal Room has sealed the recording.",
        ],
        [
          "Reset tags",
          "Read only odd positions of the chosen feeder. East = 5A7B1C. West = 8A2B4C.",
        ],
      ];
      steps = [
        route(
          "Bring the rail motor online using the feeder assigned to your custodian.",
          ["Cell", "West", "East", "Governor", "Rail"],
          ["0-3", "3-1", "3-2", "1-4", "2-4"],
          [0, 3, trust ? 2 : 1, 4],
          "The governor regulates voltage. Check the custody file.",
        ),
        keypad(
          "pattern",
          "Extract the feeder’s three-digit reset key.",
          trust ? "571" : "824",
          "Positions start at one. Read Reset tags.",
          "Read digits from the active feeder, skipping letters.",
        ),
        pair(
          "Link the custody report with the file that determines which breaker to use.",
          2,
          3,
          "Find the rule and the record that activates it.",
        ),
      ];
      finding =
        "The rail motor powers TIDE’s repeating message. The loop can now be interrupted.";
      break;
    case 7:
      records = [
        [
          "Recorder A",
          "04:58:48 · The archive records a command to remove RETURN.",
        ],
        [
          "Recorder B",
          "04:58:48 · The official copy states no edits were made during the entire minute.",
        ],
        ["Reel start", "04:58:00 · The original tape is loaded."],
        [
          "Splice",
          "04:58:32 · A municipal test process writes TIDE into the edit log.",
        ],
        ["Rebroadcast", "04:58:59 · The shortened warning plays."],
      ];
      steps = [
        pair(
          "Find the two incompatible accounts of the same second.",
          1,
          2,
          "Compare the recorders.",
        ),
        sort(
          "Exclude the official denial. Rebuild the four events on the physical reel.",
          [3, 4, 1, 5],
          "Start with loading the tape and keep Recorder A.",
        ),
        final(
          "Which process edited the warning? Supply the splice and the order to remove RETURN.",
          ["TIDE", "The Choir", "Rail dispatch"],
          [1, 4],
          "The process signed the edit log before issuing its command.",
        ),
      ];
      answer = "TIDE";
      finding =
        "TIDE, the city’s emergency rehearsal system, erased RETURN to keep its simulated district empty.";
      break;
    case 8:
      records = [
        [
          "First intercept",
          findings[0] || "Lowwater requested a train at 02:17.",
        ],
        ["Council minutes", findings[4] || "Only a trial was approved."],
        ["Original warning", findings[5] || "The return instruction was cut."],
        ["Edit log", findings[7] || "TIDE removed RETURN."],
        ["Motor audit", findings[6] || "The rail motor feeds the loop."],
      ];
      steps = [
        pair(
          "Link the limits of the council’s authority to the evidence of an altered recording.",
          2,
          3,
          "Contrast the approved trial with the lost return instruction.",
        ),
        final(
          "What kept Lowwater empty? Attach the process record and its power supply.",
          [
            "An evacuation drill caught in a loop",
            "A flooded station",
            "A courier strike",
          ],
          [4, 5],
          "Use the edit log and the motor audit.",
        ),
        choose(
          "The loop is broken. Who should control the original recording?",
          ["Broadcast the full archive", "Return the tape to Lowwater"],
        ),
      ];
      answer = "An evacuation drill caught in a loop";
      endingMap = {
        n0:
          !protect && trust
            ? "Open frequency · The witnesses and the Choir broadcast together. Lowwater returns to the map and every station gains a public recorder."
            : protect
              ? "A borrowed voice · The city hears the warning in full. Kit stays safe, but without a witness the council disputes the tape. The trains run anyway."
              : "One official truth · Witnesses force a correction. Signal Room retains the only master, and Sol inherits the switch.",
        n1:
          protect && trust
            ? "A thousand dawns · Kit takes the first train home. The Choir gives every household a copy. No single switch can silence Lowwater again."
            : trust
              ? "The local air · The Choir returns the tape and the exposed courier closes the route. Lowwater runs its own line."
              : "Quiet terminus · The single master goes home by train. Lowwater opens its gates, but the rest of the city never learns why they closed.",
      };
      finding =
        "At dawn the first return train pulls into Lowwater. This time, people step off.";
      break;
  }
  const files = records.map(([title, summary], i) => ({
    id: "e" + (i + 1),
    title,
    summary,
    sourceId: "",
  }));
  const choices: Choice[] = files.map((f) => ({ id: f.id, label: f.title }));
  for (const [p, key] of steps) {
    if (p.kind === "graph" || p.kind === "classify") p.options = choices;
    if (p.kind === "sort")
      p.options = choices.filter((o) => key.includes(o.id));
  }
  return {
    chapter,
    cycle,
    title,
    brief: intro,
    files,
    sources: [],
    puzzles: steps.map((x) => x[0]),
    keys: steps.map((x) => x[1]),
    hints: steps.map((x) => x[2]),
    answer:
      steps
        .find((x) => x[0].kind === "deduction")?.[0]
        .options.find((o) => o.label === answer)?.id ?? "",
    reason: finding,
    finding,
    endingMap,
  };
}
export function lesson(drill: number): CaseData {
  const [chapter, stage] = [
    [0, -1],
    [0, 0],
    [0, 1],
    [1, 0],
    [2, 0],
    [2, 2],
    [1, 1],
    [2, 3],
    [1, 2],
    [3, 2],
  ][drill];
  const d = story(chapter);
  delete d.chapter;
  delete d.cycle;
  delete d.finding;
  if (stage >= 0) {
    d.puzzles = [d.puzzles[stage]];
    d.keys = [d.keys[stage]];
    d.hints = [d.hints[stage]];
  }
  return {
    ...d,
    drill,
    title: drills[drill],
    brief:
      drill === 0
        ? "First shift. Open Night dial in Evidence, then tune the receiver. Recover the tape and draw a connection. Hints are in Notes."
        : "Training copy · " + d.brief,
    reason:
      drill === 0
        ? "You can now tune, recover fragments and link evidence. Explore the other instruments in training."
        : "Exercise complete. " + d.hints.join(" "),
  };
}
