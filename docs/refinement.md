# Signal Room verification · 19 December 2026

## Before and after

| Area | Audit finding | Refinement |
| --- | --- | --- |
| Opening | The demo launched a regular mission with a code pane above the game. The landing copy called every board live. Mobile left Training alone on a second row. | A full-width phone action leads to a two-way decision. Source is one click away. The board identifies authored, generated and fallback layouts. |
| Investigation | Independent missions followed a fixed sequence. Graph verification and tuning already worked. | The guided lead selects an instrument before generation. The receiver withholds one record from the public view and rejects early access. The graph requires inspection and identifies missing phrases on a mismatch. Verified evidence carries into the final form. |
| Provenance | Run identity was mostly visible at debrief. A fallback could appear generated after reload. | The board identifies the actual Monid endpoint, run and cache status. Session state records fallback stages going forward. Older layouts lack this history. |
| Feedback | A looping scope and overlapping submit tones competed with result cues. | The waveform settles after two passes. Submissions use the result tone, volume zero silences cues and reduced motion remains available. |
| Recovery | A short health timeout and degraded screen offered practice even though every mission requires storage. Resume errors could appear as health failures. | The initial probe allows 12 seconds. Storage failures retain Retry. Mission loading errors stay separate. A missing live configuration explains setup. Known credit failures can switch to explicitly labelled saved practice. |

The existing story, campaign decisions, ten training options, independent cases, authentication, signed guest cookies, budgets, database schema and OpenUI component library remain in place. No migration was added. The guided routes use existing components. A direct comparison is available in the [carrier](carrier.gif) and [archive](records.gif) captures.

## What ran

- Node 22.20.0, production Next.js webpack build, ESLint and TypeScript passed. Vitest passed 39 tests across six files. Vite warns about a future native config loader change. The client scan found no private markers in 25 assets.
- Chrome passed 10 Playwright tests in 37.6 seconds against isolated embedded PostgreSQL. Coverage included account registration and sign-in, campaign progression, training, both guided branches, practice replay, keyboard sorting, touch, interrupted streaming, owner isolation and duplicate submissions. Screenshots covered desktop, tablet and 390 px phone layouts. The separate restart probe verified the same mission ID, deadline and hint after restarting the server. Its first run timed out during cold start. The probe now tolerates a transient timeout after a confirmed outage.
- One authorized local production-build demo used real provider keys with an isolated database and a USD 0.10 Monid ceiling. Discovery, inspection and execution succeeded for **tinyfish/free/search**. Monid reported zero microdollars. Other allowlisted tools were not independently verified. OpenUI charges were not measured.
- The archive path produced four sources for Machu Picchu. Both the graph and deduction streamed 15 NDJSON frames apiece. Resuming returned the committed graph in one frame. The player linked Construction Chronicle and Royal Retreat Report, transmitted the answer and earned 1,000 points. See the [live board](trace-live.png). The first board took about 29 seconds of server work. The clock showed 41 seconds of play including a pause for resume. A 60-second wall-clock run is not guaranteed. Only the archive branch used paid services. Both branches passed with saved cases.
- The configured Neon connection exposed all 12 expected tables in a read-only schema check. Local migrations through 003 succeeded. Tests covered applying migrations twice. No production migrations or data writes were performed.

## Deployment status

The existing [Vercel health endpoint](https://signalroomv1.vercel.app/api/health) returned HTTP 200 repeatedly with a Secure, HttpOnly guest cookie. The reported storage error did not recur on those reads. The deployment reported live, accounts, password, Google and mail disabled. The auth session endpoint returned 503 for missing configuration. Campaign access returned 401 as a guest. Production mission creation was not exercised because it also deletes expired guest rows. A successful health read does not establish write availability or prove that Vercel uses the locally configured Neon database.

The changes have not been deployed. Before judging, configure the production environment using the [setup guide](agency.md), including the exact HTTPS account origin, separate signing secrets, a login provider, Monid and OpenUI credentials, model and live flag. Verify spending limits and the target database before redeploying. Recheck health and test a guest save, an account login and a live case on that deployment. Remote OAuth, mail delivery, real credit exhaustion and every possible model layout remain unverified. The original video predates the branching demo.
