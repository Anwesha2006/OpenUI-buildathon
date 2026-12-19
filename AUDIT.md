# Signal Room — Technical Audit (Step 0)

**Date:** 2026-12-19  
**Repository:** `d:\OpenUI buildathon`  
**Live site (Vercel project `signalroom`):** `https://signalroom-rho.vercel.app/` (PRD references `signalroomv1.vercel.app`)

---

## Executive Summary

OpenUI **is already genuinely in the loop** via `@openuidev/lang-core@1.3.1` and `@openuidev/react-lang@1.3.1` with streaming SSE → NDJSON → `<Renderer />`. However, four gaps prevent it from winning the Wildcard track today:

1. **Invisible OpenUI proof in production:** The raw OpenUI Lang viewer is gated behind `process.env.NODE_ENV === "development"` (`src/components/console.tsx:565-571`). Judges on Vercel cannot see OpenUI Lang at all.
2. **Over-constrained visual variation:** `validateUI()` (`src/lib/server/composition.ts`) locks `MissionPrompt` to slot 0, `HintControl` to slot 4, and forces a 1:1 match with `savedLayout(game)`. Worse, `Stack` (`src/components/console.tsx:64-129`) ignores the model's `ConsoleStack` block order by rendering fixed `rail` / `canvas` / `notes` buckets.
3. **Relay & fallback fragility:** The landing page waits on `GET /api/health` with an 85s timeout and disables all launch buttons until it resolves (`src/app/page.tsx:536-625`). There is no 5s timeout, no `connecting / ready / degraded` state, and no automatic fallback to saved cases on live provider failure/quota exhaustion.
4. **No second physical/unexpected surface yet:** Workstream 2 is unbuilt and intentionally held pending owner hardware selection (Field Radio, Receipt Printer, or Retro Display).

---

## 1. Framework, Hosting, Database & Model Providers

| Area | Current Implementation | Location |
| --- | --- | --- |
| Framework | Next.js `16.5.3` (App Router, webpack), React `19.3.1`, TypeScript `6.0.3`, Tailwind `4.3.5`, Zod `4.6.7`, `motion@15.0.3`, `lucide-react@1.94.0` | `package.json` |
| Node runtime | Pinned to `"node": "22.x"` in `package.json` (Vercel previously defaulted to `26.x`) | `package.json` |
| Hosting | Vercel (`prj_1R3KEvNxaG0bATFsCaHl1oRmKrq4`), API routes: `/api/[[...route]]` (`maxDuration = 90`, `runtime = "nodejs"`) and `/api/auth/[...all]` | `src/app/api/` |
| Database | Neon PostgreSQL (`DATABASE_URL`, pooled, `postgres@4.3.0`, `prepare: false`, TLS). Embedded PGlite is disabled on Vercel (`LOCAL_POSTGRES=false`). Migrations `001`–`003` are applied (12 tables verified). | `src/lib/server/db.ts`, `migrations/` |
| Evidence provider | **Monid** (`https://api.monid.ai/v1`), allowlisted search tools with 30-min PostgreSQL cache in `sr_sources` | `src/lib/server/monid.ts` |
| Model provider | **OpenUI / Thesys Gateway** (`https://api.thesys.dev/v1`) via `openai@7.79.0`, configured with `OPENUI_API_KEY` + `OPENUI_MODEL` | `src/lib/server/gateway.ts` |
| Local env status | `DATABASE_URL`, `SESSION_SIGNING_SECRET`, `MONID_API_KEY`, `OPENUI_API_KEY`, `OPENUI_MODEL` are set in `.env.local`; **`LIVE_MODE_ENABLED=false`**. | `.env.local` |
| Vercel env status | Last MCP inspection of `prj_1R3KEvNxaG0bATFsCaHl1oRmKrq4` returned `envs: []` (`hiddenProductionEnvCount: 0`). Production env vars must be confirmed/synced before redeploying. | Vercel project settings |

---

## 2. How OpenUI Is Used Today

### Active Pipeline
1. **Component schema (`src/lib/library.ts`):** Registers 18 components (`ConsoleStack`, `MissionPrompt`, `EvidenceList`, `EvidenceCard`, `SourceLink`, `MissionDebrief`, `StatusMessage`, `HintControl`, plus 10 puzzle components: `EvidenceGraph`, `SignalAnalyzer`, `FragmentRack`, `CipherPuzzle`, `PatternMatch`, `RoutePanel`, `DecisionControl`, `SortPuzzle`, `ClassifyPuzzle`, `DeductionPuzzle`) and the `Relay` action.
2. **Model generation (`src/lib/server/gateway.ts:compose()`):** Sends `schemaLibrary.prompt({})` plus stage JSON to `https://api.thesys.dev/v1` with `stream: true`. Each line is checked with `safeLine()` and forwarded as an NDJSON `{ delta }` frame. At stream end, `validateUI()` parses the full output with `createParser(schemaLibrary.toJSONSchema())`.
3. **Validation & retry (`src/lib/server/workflow.ts:consoleStream()`):** Retries once on `invalid_ui`, emits `{ reset: true }` before retrying, and stores the validated OpenUI Lang string in `sr_sessions.state.ui[stage]`.
4. **Live rendering (`src/components/console.tsx`):** Feeds the streamed `raw` OpenUI Lang string directly into `<Renderer library={library} response={raw} isStreaming={streaming} onAction={...} />`.
5. **Practice & story cases:** Already run through the exact same pipeline via `savedLayout(game)` → `validateUI()` → `<Renderer />`.

### Gaps vs. Workstream 1
- **No production "show the source" toggle:** Raw OpenUI Lang is hidden behind `NODE_ENV === "development"` (`src/components/console.tsx:565-571`). No button or keyboard shortcut exists.
- **Layout rigidity:**
  - `safeLine()` and `validateUI()` restrict block order (`prompt` must be index 0, `hint` index 4), allow only two layout enums per puzzle (`rows` vs `grid`/`timeline`), and disallow any panel/order/variant diversity beyond `EvidenceList` card order and `status` placement.
  - `Stack` (`src/components/console.tsx:64-129`) puts blocks into hardcoded `rail` / `canvas` / `notes` containers instead of honoring the model's `ConsoleStack` ordering/arrangement.
- **No parse-error fallback to saved layout/case:** If both OpenUI generation attempts fail (`invalid_ui` or provider error), `consoleStream()` emits `{ error }` and leaves the player blocked.
- **Practice cases share one layout template:** `savedLayout(game)` generates an identical structure for every theme and stage.
- **Action routing:** `Relay` actions (`OPEN_EVIDENCE`, `PIN_EVIDENCE`, `SUBMIT_PUZZLE`, `REQUEST_HINT`, `DRAFT`) are processed deterministically by `src/lib/server/game.ts:apply()`. Advancing a stage *does* invoke the model to generate fresh OpenUI Lang for the next stage in live mode. This keeps answer verification tamper-proof and fast while keeping OpenUI in the rendering loop for every stage.

---

## 3. Authentication & Sign-In Wall

- **Playable without signing in:** **Yes** for **Training**, **Independent Practice**, and **Live Missions**. Guest identity uses an HMAC-signed HttpOnly `relay` cookie issued by `GET /api/health` (`src/lib/server/auth.ts`).
- **Sign-in required only for:** **Story campaign** (`/api/missions` returns `401 "Sign in to play the campaign."` when `mode === "story"` and no Better Auth session is present).
- **Indirect lockout:** All launch buttons (`Start live mission`, `Practice mission`, `Training`, `Story campaign`, `Sign in`) have `disabled={!health}`. If `/api/health` fails or hangs, even guest practice is blocked.

---

## 4. What "Connecting to the relay…" Waits On

- On mount, `src/app/page.tsx:467-487` calls `GET /api/health` using `request()` with an **85-second timeout** (`AbortSignal.timeout(85000)`).
- `GET /api/health` (`src/app/api/[[...route]]/route.ts:39-72`) runs:
  1. `current(req.headers)` — checks Better Auth cookie/session only if `better-auth.session_token` is present.
  2. `identify(req, true)` — validates or generates the guest UUID (requires `SESSION_SIGNING_SECRET` ≥ 32 chars).
  3. `transaction(...)` — connects to Neon PostgreSQL and queries `sr_sessions` + `sr_profiles` for any active session.
  4. `profile(...)` — only if signed in.
- Prior to our DB migration fix, step 3 threw `42P01: relation "sr_profiles" does not exist` and returned `503` (108 ms). That migration is now applied to Neon `neondb`.
- Still missing on the client: a 5-second timeout, explicit `connecting / ready / degraded` state label, and automatic Practice mission offer when the relay is slow or degraded.

---

## 5. Reliability, Cost Protection & Judge Polish Gaps

- **First-token speed:** Live missions execute `discover` → `inspect` → `run` → `poll`* → `compile` before `consoleStream()` opens. Once `consoleStream()` begins, OpenUI Lang lines stream progressively as SSE chunks arrive.
- **Caps & fallback:**
  - Existing: hourly rate limits (`6` live / `100` practice per owner and IP bucket), per-mission Monid cost cap (`MONID_MAX_ESTIMATED_COST_USD`), global daily Monid budget (`MONID_DAILY_BUDGET_USD`).
  - Missing: global daily live-mission count cap covering OpenUI model calls, clear per-session live limit messaging, and **automatic fallback to a saved practice case** when a live cap, quota, or provider outage occurs mid-start or mid-mission.
- **Cold starts:** `GET /api/health` already warms `/api/[[...route]]` on page load.
- **Landing copy & demo path:** Landing page does not mention OpenUI Lang, has no "How it works" link to the source toggle, and has no 60-second guided demo button.

---

## 6. Reproducing Live Flow Locally

- Live mode is currently disabled in `.env.local` (`LIVE_MODE_ENABLED=false`) to prevent accidental paid calls.
- All automated tests (`npm test`, 31/31 passing), typecheck, lint, production build, and client secret scan pass locally on Node `v22.20.0`.
- Neon `neondb` migrations `001`–`003` are applied and verified; `SELECT 1` and the exact `/api/health` query succeed.
- To run a paid live smoke test after confirming provider balances:
  ```powershell
  $env:LIVE_MODE_ENABLED='true'; $env:RUN_LIVE_SMOKE='yes'; node --env-file=.env.local scripts/live-smoke.mjs
  ```

---

## 7. Open Questions for Owner (Required Before Workstream 2)

1. **Submission deadline?**
2. **Which Workstream 2 second surface** matches hardware on hand? (`Field radio`, `Receipt printer`, or `Retro display`)
3. **Model provider & API budget** available for live judge traffic (keep `LIVE_MODE_ENABLED=true` on Vercel with separate Gateway spend limits)?

