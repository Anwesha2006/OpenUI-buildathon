# SIGNAL ROOM 2.0

[Production setup, health checks and verified live test](docs/production.md)

An original investigative adventure about the disappearance of Lowwater. [Implementation report, configuration and deployment](docs/agency.md).

[Cinematic interface, controls, accessibility settings and release checks](docs/cinema.md) · [Desktop](docs/home.png) · [Phone](docs/mobile-home.png) · [Image evidence](docs/inspector.png)

## Follow the 02:17 transmission

Choose **Begin Investigation**, then pick a lead. The choice is immediate. Allow about a minute for play, plus variable provider latency. No account is required. The relay labels authored, generated and fallback boards. **Show source** reveals the actual program behind the controls.

### Gameplay transmission

The bundled recording shows **The Long Flyby**, a saved OpenUI practice mission. The inline preview starts at 9.9 seconds to skip the recorded landing screen. **Watch Gameplay** plays the entire clip. When replacing the recording, update the mission label and preview start in `src/components/transmission.tsx`.

Place the same real 16:9 gameplay capture in `public/media/signal-room-demo.webm` and/or `public/media/signal-room-demo.mp4` (H.264 with fast start for broad compatibility). Add a matching frame at `public/media/signal-room-poster.webp`. Restart development or rebuild for production after adding or replacing files. The home page checks for nonempty assets at render time. Without a recording it shows the relay artwork or supplied poster and opens two labeled stills from the guided OpenUI practice tests.

For the recording, follow a live investigation from Monid evidence acquisition through opening a source, interacting with the generated OpenUI board, inspecting **Show source**, and transmitting a finding. Verify the live attribution before recording. Keep credentials and personal information out of frame and include on-screen captions for any narration.

| Trace the carrier | Cross-check records |
| --- | --- |
| Inspect a surviving excerpt. Add its letter count to the base frequency and lock the receiver to release a missing file. | Inspect two records and connect the matching phrases. A verified link attaches both records to the transmission. |
| ![Saved carrier path](docs/carrier.gif) | ![Saved archive path](docs/records.gif) |

These GIFs sequence screenshots from real Chrome practice runs with edited timing. [Live Monid and OpenUI capture](docs/trace-live.png) · [Before and after, test results and deployment blockers](docs/refinement.md).

## Adaptive Investigation Engine

```mermaid
flowchart TD
    A[Player chooses a lead] --> B[Next.js mission route]
    B --> C[Monid discovery and bounded web search]
    C --> D[Normalize sources and validate model excerpts]
    B --> E[Saved practice records]
    D --> F[Private case and proof pair]
    E --> F
    F --> G{Selected lead}
    G -->|Carrier| H[SignalAnalyzer with one record withheld]
    G -->|Archive| I[EvidenceGraph with inspection locks]
    H --> J[Public stage and allowed OpenUI grammar]
    I --> J
    J --> K[Live Gateway stream or authored layout]
    K --> L[Statement checks and OpenUI Renderer]
    L --> M[Validated Relay action]
    M --> N[(PostgreSQL session and receipts)]
    N --> O[Release file or attach verified link]
    O --> P[DeductionPuzzle and final transmission]
```

The server selects the legal instrument and evidence set. In live play the model composes the workspace, evidence order, status placement and puzzle presentation. The renderer emits typed actions. Only the server can award a link, unlock a record or score a transmission. Inspecting an excerpt, tuning a frequency and drawing a link all change persisted state. No free-text answer or model judgment can complete a stage. The two guided paths converge on the same source-backed answer with different evidence and debriefs. Full independent missions and the authored Lowwater campaign retain their own progression.

The lead, accepted layouts and fallback flags live in the existing JSONB session. Action receipts prevent duplicate submissions. Profiles, rewards and campaign decisions use separate relational tables. Provider reservations use durable counters, and a short-lived source cache avoids repeat searches. See [the migrations](migrations) and [account deployment guide](docs/agency.md).

## Quick preview

With Node 22.20+ and npm installed, run `npm ci`, `npm run build` and `npm run preview`. Open [the local game](http://127.0.0.1:3217). Preview uses its own local PostgreSQL files, has no outgoing paid requests and supports local email/password accounts. Use a unique test password. For live investigations and deployment see the guide below.

* **Story campaign** opens after registration. Explore six districts, solve nine missions and choose who holds the tape. The map retains your findings, including decisions. Select Relaxed for no deadline.
* **Training** includes the interactive first shift and individual instruments. No account or keys needed.
* **Independent cases** retain the three classic practice games. Live cases use five or six linked challenges with real Monid evidence, with up to 30 minutes of source reuse, and streamed OpenUI Lang for each stage.

## Original release media

[Watch the 60-second live demo](docs/live-demo.mp4) · Real Monid and OpenUI session with waiting shortened and gameplay slowed for readability.

A single-player investigation game played on a fictional intelligence relay. Inspect public evidence, reconstruct a timeline or classify records, then transmit one answer with two supporting files. Classic Standard runs last five minutes. Extended live cases have 20 minutes and story missions have 15 minutes. Relaxed runs have no deadline.

[Watch the saved-case practice walkthrough](docs/practice.webm) · [Phone](docs/mobile.png) · [Tablet](docs/tablet.png) · [Investigation](docs/investigation.png) · [Timeline](docs/timeline.png) · [Debrief](docs/debrief.png)

![SIGNAL ROOM mission selection](docs/home.png)

## Local setup

Use Node 22.20+ with npm, Chrome and a current operating system. This project uses Next.js App Router, strict TypeScript, React, Tailwind, Zod, PostgreSQL and OpenUI React Lang. Dependencies are locked. Use one local server at a time with the embedded database.

1. Run `npm ci`.
2. For a fresh checkout, copy `.env.example` to `.env.local`. Keep any existing local values. Set `SESSION_SIGNING_SECRET` to a new random secret of at least 32 characters, for example the output of `node -p "require('crypto').randomBytes(32).toString('hex')"`. Changing it invalidates existing cookies.
3. Set a dedicated PostgreSQL connection string in `DATABASE_URL` with TLS enabled for a managed service. Set `LOCAL_POSTGRES=false` when using a hosted database. For offline practice on this computer only, leave the URL empty and explicitly set `LOCAL_POSTGRES=true`. This runs embedded PostgreSQL via PGlite backed by `.local/relay`. The managed URL takes precedence and a failed connection never falls back. The local adapter is disabled on Vercel.
4. Stop the local server before migrating the embedded database. Run `npm run migrate` to apply migrations 001 through 003. Set the new account and email settings in [the setup guide](docs/agency.md) before using the campaign. The second migration repairs any earlier double-encoded session rows that match their mission IDs.
5. Start `npm run dev` and open [the local relay](http://localhost:3000). Use the same hostname to resume. Allow first-party cookies. Choose **Practice mission**. All three saved cases and prewritten OpenUI layouts work without spending provider credit.

## Real generation

Keep secrets out of public variables, logs and commits. Use server-side settings in `.env.local` or in the hosting environment. Restart after changes.

| Setting | Value |
| --- | --- |
| MONID_API_KEY | Workspace key from [Monid](https://app.monid.ai/access/api-keys) |
| OPENUI_API_KEY | Key for the [OpenUI Gateway](https://www.openui.com/docs/gateway/api/chat-completions) |
| OPENUI_MODEL | Exact enabled Gateway model identifier with chat completion and streaming support. Compilation and stage generation use this model. The live test used `google/gemini-4-neon-free`. Check availability, token limits and pricing for your account. |
| LIVE_MODE_ENABLED | Set to `true` to allow paid generation |
| MONID_MAX_ESTIMATED_COST_USD | Default 0.10 per mission |
| MONID_DAILY_BUDGET_USD | Default 1.00 per UTC day across owners |

Choose **Start live mission**. The server discovers a public web search tool, checks for cached evidence, and on a miss inspects its current schema and price, reserves funds, submits one bounded search, and checks the provider status and evidence. A queued run is polled by ID. Search results are restricted to HTTPS on selected public publishers. Two source records at minimum must support generation. Source timestamps refer to retrieval, not publication.

The [Monid pipeline](https://docs.monid.ai/api/overview.html) uses a constrained set of provider paths. Update the allowlist and normalization tests if the catalogue changes. A single run per case, ten normalized records, a 1.5 MB response cap, and conservative reservations limit exposure. A supported count field is mandatory for per-result billing. Actual USD charges reconcile reservations where reported. Uncertain calls keep their reservation. The limits cover **Monid only**. Set a separate spend limit at the model provider. Live creation allows six cases per hour per owner and IP bucket, with a shared daily cap set by LIVE_DAILY_MISSION_CAP (default 50). The Vercel trusted forwarding header supplies the IP bucket. Local installations share a bucket. Practice has a separate limit of 100 starts per hour.

The private compiler requests JSON through the OpenAI-compatible Gateway at `https://api.thesys.dev/v1`. The server checks exact excerpts, source IDs, distinct alternatives, years or matching phrases, and supporting records before exposing the puzzle. This is structural grounding. Human review still matters for ambiguity, source quality and interpretation. Each stage composition request receives public clues, the active stage and the generated [OpenUI library specification](https://www.openui.com/docs/build-agents/ui-generation). The model arranges files, selects a puzzle layout and places status feedback within the allowed component grammar. The response reaches the actual Renderer in complete statement increments over NDJSON. Server-side SDK parsing validates the full graph before actions unlock. Invalid output has at most one correction per generation. Development diagnostics appear below the game. The optional remote development inspector is disabled so local controls receive clicks.

## Persistence and rules

The catch-all Node route handles `/api/health`, creation at `/api/missions`, owner reads by mission ID and the `progress`, `ui`, `actions`, `source` and `debrief` subroutes. Health initializes the signed HttpOnly owner cookie and reports configuration presence. It does not validate provider access. Guest URLs resume in the original browser profile. Signed-in players can restore sessions on another device after signing in.

Each session row holds a private JSONB aggregate with the compiled case, validated stage layouts, run audit data, claim lease and game state. Transactions use row locks, request IDs and revisions. Separate tables hold action receipts and durable budget/rate counters. Issuing paid requests occurs outside row locks after acquiring a lease. A later request cannot silently repeat an uncertain paid operation. Anonymous sessions expire from access after seven days and cleanup runs on creation. Never use this database for sensitive records.

The standard timer starts on the first validated playable screen and continues when the browser closes. The server awards 1,000 points minus 75 per wrong submission and 100 per hint, plus up to 250 based on remaining time. The score cannot drop below zero. Expiry is unranked. Relaxed omits the bonus. Hints are limited to one per stage. Practice replay preserves the case and never requests new evidence.

## Verification

Run these from the repository root after setup.

```sh
npm run lint
npm run typecheck
npm test
npm run build
node --env-file=.env.local scripts/check-client.mjs
npm run start -- --hostname 127.0.0.1
```

In a second terminal run `npm run e2e`. The Playwright suite uses installed Chrome on `http://127.0.0.1:3000`. Set TEST_URL to target another local deployment. It writes review screenshots to docs. Ordinary tests use a separate in-memory PGlite database for transactional tests and synthetic HTTP responses only in the test suite. The browser tests run genuine practice sessions against the configured application database. Use a dedicated test database.

- `node scripts/restart-check.mjs` holds a real browser session while you restart the local server. It verifies that the active timer and hint persist.
- `npx playwright install ffmpeg` and `node scripts/record.mjs` record a practice walkthrough on the running production server.
- For an **explicit paid check**, configure live mode, migrate, restart, confirm both provider balances and run `$env:RUN_LIVE_SMOKE='yes'; node scripts/live-smoke.mjs` in PowerShell. This attempts two relaxed cases. The script checks real stream frames, visible clues, submissions, source links, run IDs and differences in generated layouts. It fails if the answer needs a human inference that the script cannot make. Never run this automatically in CI. A successful script still needs a human source review.
- For a manual check, select Lost Places, then Science Archive, each with Start live mission. Inspect the progress requests, each UI stream per run and the final Monid retrieval details. Compare the quoted evidence to the linked pages. Confirm that the cases have different arrangements and the UI reacts to real submissions. Check narrow touch controls, keyboard sorting and the unranked expiry report.

## Troubleshooting

- **Storage offline** — verify the signing secret, TLS and migration. Do not run multiple processes on one embedded PostgreSQL directory.
- **Cannot resume** — use the original browser profile and hostname. Cookie clearing, secret rotation or retention expiry removes owner access.
- **Invalid output or empty evidence** — the app rejects ungrounded clues and invalid OpenUI. Resume an interrupted stream or choose practice. A new live mission may incur another charge.
- **Uncertain billing** — check the provider dashboard. The server will not repeat an uncertain paid search. A stale lease can block that case.
- **Insufficient balance or rate limit** — check both accounts, the per-case cap, daily budget and hourly limits. Health only checks configuration and database connectivity.

## Deployment and demo

For Vercel, import the repository as a Next.js application, configure the server variables separately for the desired environment, disable embedded storage, and migrate the dedicated remote database before deployment. Use a pooled connection suitable for serverless transactions. Confirm the chosen plan supports the route's 90-second duration and response streaming. Keep the same signing secret across instances. Test the deployed URL and inspect the real requests before sharing.

The [practice video](docs/practice.webm), [original live demo](docs/live-demo.mp4) and [Science Archive screenshot](docs/live-science.png) are from the first release. [Lost Places](docs/live-lost.png) and its [mobile debrief](docs/live-mobile.png) show the six-stage 2.0 verification run.

To record a new paid check set RECORD_LIVE=yes alongside RUN_LIVE_SMOKE=yes. To limit it to one case, also set LIVE_THEME to the exact domain name. The untrimmed recording goes to `docs/live-session.webm`. Label timing edits and consult the [official event rules](https://www.burnthechat.com/) before submitting a repo, recording or public post.

The hero is original generated artwork. See [art notes](docs/art.md) for the image prompt. Fonts are locally bundled Barlow Condensed and IBM Plex Sans/Mono through Fontsource. Icons use Lucide. Practice source links and summaries are in `src/lib/server/fixtures.ts`.
