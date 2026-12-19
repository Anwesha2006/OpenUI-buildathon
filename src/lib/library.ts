import {
  createLibrary,
  defineComponent,
  defineAction,
} from "@openuidev/lang-core";
import { z } from "zod";

export const relayAction = defineAction({
  name: "Relay",
  description: "Dispatch a typed game control through the host.",
  params: z.object({ command: z.string() }),
});
function part<T extends z.ZodObject>(
  name: string,
  props: T,
  description: string,
) {
  return defineComponent({ name, props, description, component: null });
}
const empty = () => z.object({});
const SourceLink = part(
  "SourceLink",
  z.object({ file: z.string() }),
  "Reference for a file ID",
);
const EvidenceCard = part(
  "EvidenceCard",
  z.object({ file: z.string(), link: SourceLink.ref }),
  "Open a record with a matching source",
);
const EvidenceList = part(
  "EvidenceList",
  z.object({ cards: z.array(EvidenceCard.ref) }),
  "Evidence rail, all cards once",
);
const MissionPrompt = part(
  "MissionPrompt",
  empty(),
  "Show the current objective",
);
const layout = () => z.object({ layout: z.enum(["grid", "rows"]) });
const ClassifyPuzzle = part(
  "ClassifyPuzzle",
  layout(),
  "Select the relevant records",
);
const SortPuzzle = part(
  "SortPuzzle",
  z.object({ layout: z.enum(["timeline", "rows"]) }),
  "Order records by date",
);
const DeductionPuzzle = part(
  "DeductionPuzzle",
  layout(),
  "Pick a candidate and supporting evidence",
);
const EvidenceGraph = part("EvidenceGraph", layout(), "Evidence Graph");
const SignalAnalyzer = part("SignalAnalyzer", layout(), "Signal Analyzer");
const FragmentRack = part("FragmentRack", layout(), "Fragment Rack");
const CipherPuzzle = part("CipherPuzzle", layout(), "Cipher Puzzle");
const PatternMatch = part("PatternMatch", layout(), "Pattern Match");
const RoutePanel = part("RoutePanel", layout(), "Route Panel");
const DecisionControl = part("DecisionControl", layout(), "Decision Control");
const MissionDebrief = part("MissionDebrief", empty(), "Mission Debrief");
const HintControl = part("HintControl", empty(), "Reveal the current clue");
const StatusMessage = part("StatusMessage", empty(), "Stage feedback");
const ConsoleStack = part(
  "ConsoleStack",
  z.object({
    blocks: z.array(
      z.union([
        EvidenceList.ref,
        MissionPrompt.ref,
        EvidenceGraph.ref,
        SignalAnalyzer.ref,
        FragmentRack.ref,
        CipherPuzzle.ref,
        PatternMatch.ref,
        RoutePanel.ref,
        DecisionControl.ref,
        MissionDebrief.ref,
        SortPuzzle.ref,
        ClassifyPuzzle.ref,
        DeductionPuzzle.ref,
        HintControl.ref,
        StatusMessage.ref,
      ]),
    ),
    variant: z
      .enum(["split", "evidence-right", "briefing-top", "stacked"])
      .optional(),
  }),
  "Workspace with rail, challenge and notes; optional layout variant",
);
export const parts = {
  ConsoleStack,
  EvidenceGraph,
  SignalAnalyzer,
  FragmentRack,
  CipherPuzzle,
  PatternMatch,
  RoutePanel,
  DecisionControl,
  MissionDebrief,
  MissionPrompt,
  EvidenceList,
  EvidenceCard,
  SortPuzzle,
  ClassifyPuzzle,
  DeductionPuzzle,
  HintControl,
  SourceLink,
  StatusMessage,
};
export const schemaLibrary = createLibrary({
  components: Object.values(parts),
  root: "ConsoleStack",
  actions: [relayAction],
});
