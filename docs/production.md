# SIGNAL ROOM deployment and verification

## Vercel configuration

Use the Next.js preset, Node 22.x and npm run build. Set these server-side environment variables in the intended environment. Change the hostname to the canonical public origin. Keep preview databases and credentials separate. Never prefix these settings with NEXT_PUBLIC_.

    DATABASE_URL=postgresql://<user>:<password>@<neon-pooler-host>/<database>?sslmode=require
    LOCAL_POSTGRES=false
    SESSION_SIGNING_SECRET=<random-32-bytes-as-hex>
    BETTER_AUTH_URL=https://<canonical-host>
    BETTER_AUTH_SECRET=<different-random-32-bytes-as-hex>
    MONID_API_KEY=<workspace-api-key>
    OPENUI_API_KEY=<gateway-api-key>
    OPENUI_MODEL=google/gemini-4-neon-free
    LIVE_MODE_ENABLED=true
    MONID_MAX_ESTIMATED_COST_USD=0
    MONID_DAILY_BUDGET_USD=0
    LIVE_DAILY_MISSION_CAP=5

Password registration and sign-in require DATABASE_URL, BETTER_AUTH_URL, BETTER_AUTH_SECRET and SESSION_SIGNING_SECRET. Use the exact HTTPS origin, without a path. Google and mail are optional. Without mail, addresses are unverified and password resets are unavailable. Enable verification and resets with both of these settings.

    RESEND_API_KEY=<resend-api-key>
    EMAIL_FROM=<verified-sender-address>

For Google sign-in register the exact callback https://<canonical-host>/api/auth/callback/google and set both values.

    GOOGLE_CLIENT_ID=<oauth-client-id>
    GOOGLE_CLIENT_SECRET=<oauth-client-secret>

Use http://localhost:3000 locally with the same host in the browser. Loopback password login works without email delivery outside Vercel. The OpenUI gateway supplies the model. No separate LLM key or Monid CLI session is needed.

## Release checks

1. Review migrations 001 through 003 on a Neon branch before applying to an existing database. Migration 002 repairs double-encoded session JSON. Use npm run migrate with the intended DATABASE_URL in a trusted shell for a new database. The configured Neon database already had all 12 tables, so no remote migration was run.
2. Set a provider-side OpenUI spending limit. The app limits full cases to two compiler attempts and at most two requests per stage across up to six stages. The Monid limits above permit zero-priced searches only. Explicitly set them because legacy code defaults allow paid calls if omitted. Live starts share a UTC daily cap and have hourly owner and IP limits. Practice and story use stored layouts.
3. Run npm run typecheck, npm run lint, npm test, npm run build and node --env-file=.env.local scripts/check-client.mjs. Run npm run preview and set TEST_URL=http://127.0.0.1:3217 for npm run e2e against isolated local storage.
4. After deployment approval, deploy with a Node function duration supporting 90 seconds. Keep /api/* uncached and allow streaming application/x-ndjson without buffering. Keep functions near Neon. Check /api/health on the canonical host. Provider probes are shared for 60 seconds per warm instance. When live mode is enabled, checks read the wallet, model list and an isolated conversation listing for key verification. Transient read failures are retried once. An authenticated key does not prove inference is available. Operational status reflects recent successful validated calls in that instance. Authentication readiness checks configuration and tables, not mail delivery or an external OAuth handshake.
5. Test the selected account provider, reload a saved mission and verify logout. Confirm redirects use the correct origin. Keep LIVE_MODE_ENABLED=false for previews without approved credit use. Changing Vercel variables requires a new deployment.

## Verification record

The local live gate was off. The local account URL and secret were absent. A remote deployment was not inspected. The catalog can nest TinyFish's zero-cost search under a paid result. Discovery now compares those alternatives before validating the selected schema and price.

A signed-in local production build used Neon, TinyFish /free/search and OpenUI Cloud for the Voyager 2 investigation Grand Tour Timeline. A browser resumed the stored mission after a source-link timeout, completed six streamed stages and reached a debrief with two NASA pages and one Wikipedia page. No layout fallback was recorded. Neon stored 120 XP. Search cost was zero. OpenUI billing was not independently available. These records are search excerpts with source links, not independently verified full page copies. This search returned no photographs. Same-host publisher image links are conditional.

The live run preceded final diagnostic, validation and presentation refinements. Do not assume that another model, theme, external provider or deployed environment has passed the same check.

References include the [Monid HTTP API](https://docs.monid.ai/api/overview.html), [OpenUI Gateway](https://www.openui.com/docs/gateway/api/chat-completions) and [OpenUI Renderer](https://www.openui.com/docs/openui-lang/renderer).

## Local changes and checks

- Configuration and instructions live in .env.example, .gitignore, README.md and docs/production.md. The ignored .env.local was updated locally. The preview script keeps live calls disabled.
- API changes cover src/app/api/[[...route]]/route.ts and the auth route under src/app/api/auth/[...all] (formatting only). The server modules in src/lib/server are auth, identity, profile, health, monid, workflow, game and gateway.
- Client and shared changes cover src/app/page.tsx, src/components/agency.tsx, src/components/console.tsx, src/lib/agency.ts and src/lib/contracts.ts.
- Test changes cover scripts/live-smoke.mjs, tests/browser/relay.spec.ts, tests/health.test.ts and tests/monid.test.ts. Browser screenshots go to ignored output directories.

TypeScript, lint, 43 Vitest checks and the production build passed. A scan of 25 client assets found no configured secret values or private markers. Compiled CSS included agency, cinema and base selectors and reduced-motion rules. All three source URLs responded with HTTP 200 after redirects. See [NASA Voyager 2](https://science.nasa.gov/mission/voyager/voyager-2/), [NASA anniversary article](https://science.nasa.gov/missions/voyager-program/voyager-celebrates-its-10th-anniversary/) and [Voyager 2 on Wikipedia](https://en.wikipedia.org/wiki/Voyager_2).
