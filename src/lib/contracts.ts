import { z } from "zod";
export const themes = [
  "Lost Places",
  "Science Archive",
  "Cultural Artifacts",
] as const;
export const creation = z.strictObject({
  theme: z.enum(themes),
  difficulty: z.enum(["standard", "relaxed"]),
  mode: z.enum(["practice", "live", "story"]),
  chapter: z.int().min(0).max(8).optional(),
  drill: z.int().min(0).max(9).optional(),
  requestId: z.uuid(),
  lead: z.enum(["carrier", "records"]).optional(),
  replay: z.uuid().optional(),
});
export type Setup = z.infer<typeof creation>;
export const id = z.string().regex(/^[a-z][0-9]$/);
const selection = z
  .array(id)
  .max(6)
  .refine((a) => new Set(a).size === a.length);
export const intent = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("SAVE_NOTE"), text: z.string().max(600) }),
  z.strictObject({ action: z.enum(["START", "ABANDON", "REQUEST_HINT"]) }),
  z.strictObject({ action: z.enum(["OPEN_EVIDENCE", "PIN_EVIDENCE"]), id }),
  z.strictObject({ action: z.literal("ORGANIZE"), selection }),
  z.strictObject({
    action: z.enum(["SUBMIT_PUZZLE", "DRAFT"]),
    stage: z.int().min(0).max(10),
    code: z
      .string()
      .regex(/^[A-Z0-9]{0,20}$/)
      .optional(),
    selection,
    answer: id.optional(),
  }),
]);
export type Intent = z.infer<typeof intent>;
export const revision = z.strictObject({
  expectedRevision: z.int().nonnegative(),
  requestId: z.uuid(),
});
export const command = revision.extend({ payload: intent });
export type Command = z.infer<typeof command>;
export type FileClue = {
  id: string;
  title: string;
  summary: string;
  sourceId: string;
  photo?: "orbit";
};
export type Choice = { id: string; label: string };
export type PublicPuzzle = {
  kind:
    | "sort"
    | "classify"
    | "deduction"
    | "graph"
    | "tune"
    | "sequence"
    | "cipher"
    | "route"
    | "decision"
    | "pattern";
  legend?: string;
  size?: number;
  edges?: string[];
  prompt: string;
  options: Choice[];
  count: number;
};
export type Stage = {
  title: string;
  brief: string;
  files: FileClue[];
  puzzle: PublicPuzzle;
};
export type Status =
  "acquiring" | "ready" | "playing" | "expired" | "won" | "abandoned";
export type View = Pick<Setup, "theme" | "difficulty" | "mode"> & {
  id: string;
  status: Status;
  stage: number;
  total: number;
  chapter?: number;
  drill?: number;
  links: string[][];
  draft?: { selection: string[]; answer?: string; code?: string };
  cached?: boolean;
  revision: number;
  opened: string[];
  pinned: string[];
  hints: number[];
  hint?: string;
  wrong: number;
  expires: number | null;
  now: number;
  score: number | null;
  elapsed: number;
  game?: Stage;
  phase: string;
  feedback: string;
  lead?: Setup["lead"];
  publishers?: Record<string, string>;
  images?: Record<string, string>;
  note?: string;
  rejected?: string[];
  reception?: number;
  hasUI: boolean;
  fallback?: boolean;
  trace?: string;
};
export type Source = {
  id: string;
  title: string;
  url: string;
  excerpt: string;
  imageUrl?: string;
  provider: string;
  endpoint: string;
  runId: string | null;
  retrievedAt: string | null;
};
export type Report = {
  answer: string;
  reason: string;
  chain: string[];
  sources: Source[];
  support: string[];
  submitted: string[];
  decision?: string;
  ending?: string;
  award?: {
    xp: number;
    badge?: string;
    rank?: string;
    next?: string;
    district?: number;
  };
  finding?: string;
};
export type Frame = {
  delta?: string;
  reset?: boolean;
  fallback?: boolean;
  done?: View;
  error?: string;
};
export class Fault extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "invalid",
    public retryable = false,
  ) {
    super(message);
  }
}
export function check(
  condition: unknown,
  message = "Invalid request.",
  status = 400,
): asserts condition {
  if (!condition) throw new Fault(status, message);
}
