# Signal Room 2.0 • Operator guide

## What changed

The existing Next.js relay, PostgreSQL session store, guest cookie, Monid adapter, case compiler and OpenUI renderer remain in place. Migration 003 adds tables. It preserves existing valid session rows and the game still understands the original two-stage saves.

**The Lowwater files.** Three original acts span nine missions. A night call leads from a dormant foundry to a driverless train and a city that mistakes a rehearsal for a real evacuation. Decisions about the courier, the master tape and the final transmission feed six possible epilogues. The server builds the final evidence packet from earlier findings. Completing the story allows a new cycle, retaining prior results and preventing repeat XP for the same chapter.

**How to play.** For a free introduction choose Training, then First shift. Open Evidence, read a record, pin useful ones and move them in Notes. Use the dial and arrow keys to tune. Drag fragments or use the reorder buttons. For a relationship, inspect both records and select their two nodes. Click a selected route node to undo the path from that point. The submit button validates the active stage. Wrong submissions cost 75 points and hints cost 100. Missing evidence, mistakes and timeouts never give a win. Sound is opt-in. Volume and reduced motion are in How to play.

**Accounts.** Better Auth handles credentials, OAuth and session lifecycle. The server resolves each signed-in identity to a separate investigator ID. No client-supplied owner ID is used. Profile includes name editing, password change, badges, best score, XP and the latest 50 sessions. Sign in with the same account to resume elsewhere. Import guest practice once from Profile, on the browser holding the guest cookie. Only eligible practice saves up to seven days old move across. Live and abandoned sessions stay out of this transfer.

**Save and score.** One transaction holds the session lock, checks the revision and records the action receipt. The same transaction records any chapter result, narrative decision and unique reward. The private case, evidence, tool metadata, frozen layouts, timers, drafts and relationships stay in the session JSONB. Input drafts sync after 650 ms of inactivity. Wait for a pending edit to sync before closing the tab. Rank advances every 300 XP through Network Architect. Story chapters give 180 XP once, live wins 120 per distinct run, and practice gives 25 per distinct drill or domain. Account sessions are excluded from guest cleanup.

**Procedural play.** The nine allowlisted searches span three themes. The compiler checks quoted evidence and IDs. The engine derives instruments from matching excerpts, years, letters and marker phrases. A 30-minute PostgreSQL cache keeps original publisher URLs, retrieval times and run IDs. A cache hit skips the paid search. OpenUI still generates each new live stage. Its output is line-checked and SDK-parsed before scoring actions unlock. Story and practice use authored OpenUI layouts without paid generation. Replays can use saved live sources in practice.

## Configuration

1. Use Node 22.20 or newer, then run `npm ci`. The project uses the Next.js App Router with the Node runtime.
2. For an isolated local preview run `npm run build` then `npm run preview`. Open http://127.0.0.1:3217. Stop the process before launching another copy. Preview uses `.local/agency-qa` and a locally generated secret. It explicitly disables provider calls, Google and email delivery.
3. For normal operation start with `.env.example`. Keep existing `.env.local` values. Set separate high-entropy `BETTER_AUTH_SECRET` and `SESSION_SIGNING_SECRET` values, each at least 32 characters. Generate each independently with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Use the exact application origin in `BETTER_AUTH_URL`, including port for local testing. Remote accounts require HTTPS. Keep secrets server-only.
4. Use a TLS-enabled PostgreSQL URL in `DATABASE_URL` and set `LOCAL_POSTGRES=false` for deployment. For offline development only, explicitly clear the URL and set `LOCAL_POSTGRES=true`. The hosted URL takes precedence outside the isolated preview.
5. Set `RESEND_API_KEY` and `EMAIL_FROM` for a verified sender. This activates verification on registration and password recovery. Outside loopback, password login requires email configuration. For Google set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` and register the exact origin followed by `/api/auth/callback/google`. Both providers are optional for local practice.
6. Set `LIVE_MODE_ENABLED=true` only when ready for provider charges. Supply `MONID_API_KEY`, `OPENUI_API_KEY` and `OPENUI_MODEL`. Set `MONID_MAX_ESTIMATED_COST_USD` and `MONID_DAILY_BUDGET_USD`. Configure a separate spending limit with the model provider. An uncached case makes one Monid search. The compiler and each stage may each make one correction attempt. A timed-out paid operation can require reviewing the provider log.
7. Back up the target database, run `npm run migrate` against it, then run `npm run dev` locally or `npm run build` and `npm start` for a Node deployment. Use one server per embedded database. Never use embedded storage on a serverless host.

## Deployment

Create a Next.js project using this directory on Vercel or a Node host. Use a dedicated managed database and the same stable secrets on every instance. Apply migrations before switching traffic. Set the final HTTPS origin and the OAuth redirect in the Google project. Configure the verified sender. Require a trusted reverse proxy with rate limits on authentication and generation. The Vercel IP bucket reads its platform header. Other hosts share a conservative fallback bucket. Allow at least 90 seconds for a route invocation and disable proxy buffering for NDJSON. Test registration, verification, profile recovery, guest practice and a story checkpoint on staging. Verify live spending caps and service availability separately before enabling live mode.

## Design and engineering references

The interface keeps the original relay illustration, bundled type and palette. The city is a new SVG map. Ambient tones and action cues come from Web Audio oscillators. The visual study drew on [Interface In Game](https://interfaceingame.com/articles/cyberpunk-2077-ux-ui-critique/), [Zach Bohn](https://zachgamedev.com/cyberpunk-2077/) and [HUDS+GUIS](https://www.hudsandguis.com/). Game UI Database was unavailable during review. No artwork from these references was imported.

Implementation references include [Better Auth setup](https://better-auth.com/docs/installation), [Drizzle](https://better-auth.com/docs/adapters/drizzle), [email and password](https://better-auth.com/docs/authentication/email-password), [Google](https://better-auth.com/docs/authentication/google), [Monid runs](https://docs.monid.ai/api/run.html) and the [OpenUI renderer](https://www.openui.com/docs/openui-lang/renderer).

## Verification

| Check | Observed result |
| --- | --- |
| `npm test` | 30 tests passed in six files. These include all nine campaign missions, ten practice options, six ending variants, repeated migrations, ownership, branch persistence, mail flows with test delivery, reward idempotency and provider contracts. |
| `npm run e2e` | Eight Chrome tests passed against the isolated production preview. Browser coverage includes local registration, login, logout, two-account access checks, mission one, recovery after reload, training, replay, keyboard, touch and interrupted UI recovery. |
| Static checks | TypeScript, ESLint and the production webpack build passed. Vitest reports an advisory about its future config loader. |
| Layout review | [City map](map1360.png), [mobile map](map390.png), [frequency dial](tune390.png), [evidence board](link1360.png), [reward](reward1360.png), [tablet](tablet.png) and [home](home.png). |

To reproduce, run the tests from the repository root. Start the isolated preview before browser testing and set `TEST_URL=http://127.0.0.1:3217` in the test shell. These tests create test accounts and saves. Keep them off your production database. Use `node --env-file=.env.local scripts/check-client.mjs` after the production build to scan browser assets for private markers and configured secrets.

One authorized live Lost Places case, **Andean Stone Retreat**, completed all six challenges in Chrome. The initial stage took about 32 seconds. Each stage delivered 15 stream frames. The run used one TinyFish search through Monid and seven OpenUI requests. Monid reported zero microdollars. The OpenUI bill was not available. Four records from History and National Geographic supported the case. See [desktop](live-lost.png) and [mobile](live-mobile.png). The saved result was reopened with paid calls disabled to capture the settled debrief.

Only the Lost Places domain received a 2.0 paid smoke test. The model and providers can fail, and grounding checks cannot guarantee that every generated clue is unambiguous. Automated solve time does not establish a 15–25 minute human play time. The Google callback, real inbox delivery and production host need deployment credentials. Verification and reset tests use Better Auth with a test mail transport. The hosted database was neither migrated nor used for QA. No external deployment was performed.
