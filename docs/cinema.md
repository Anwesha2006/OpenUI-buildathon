# Signal Room · Cinematic presentation

## Player walkthrough

On the [title screen](home.png), the 02:17 intercept belongs to the fiction. The relay message comes from the health endpoint. The opening is nonblocking, can be skipped and is remembered for the tab. The local receiver starts muted. Enable sound in the header and set the effects and ambient levels independently in **How to play**. That panel also holds reduced motion and low graphics.

Pick a case to see the classified briefing. It can be closed or reopened during play. The mission clock starts with the playable console, so use Relaxed to study documents without a deadline.

| Area | Changes and controls |
| --- | --- |
| [Investigation](investigation.png) | Drag the evidence separator in desktop split layouts or focus it and use left and right. Switch between Evidence, Challenge and Notes on phones. Save up to 600 characters in the mission with **Save notes**. Unsaved edits are local to the current stage. |
| [Document viewer](inspector.png) | Enlarge a document, check attribution, open the original source or pin the file. The saved Orbital photograph includes [NASA ISS005-E-15458](https://science.nasa.gov/earth/earth-observatory/easter-island-2845/), courtesy of the Earth Sciences and Image Analysis Laboratory at Johnson Space Center. Other records stay textual unless they have an actual image. |
| [Evidence graph](link1360.png) · [phone](link390.png) | Inspect files to enable their nodes. Click or press Space to select, drag or use arrows to rearrange, and group by inspection status. The server judges the proposed pair. Rejected links are marked and verified links follow the investigation. Position, grouping and zoom are temporary. |
| [Signal analyzer](tune1360.png) · [phone](tune390.png) | The dial drives the trace and spectrum. On draft save, the server returns coarse strength in 8 kHz bands, capped below 100%. It is a simulated receiver for the puzzle. Only a correct submission locks the carrier. |
| [District map](map1360.png) | The route follows the actual chapters. Select an unlocked district to read its files. Zoom, then drag the background or use arrows on the focused viewport. Reset restores the whole map. |
| Access and progression | Credentials use standard form fields, password visibility, initial focus and actual authentication errors. The [story debrief](reward1360.png) shows the server award, promotion, next case and newly available district when applicable. |

## Implementation

- `src/components/cinema.tsx` centralizes duration, spring, easing and stagger values. ScreenTransition introduces screens. StaggeredReveal sequences the launch actions. SignalPulse traces the intercept. CinematicOverlay layers the existing artwork, scanner and pointer movement. ScanReveal opens files. DecryptionReveal uncovers objectives. MissionTransition presents the dossier. EvidenceConnection draws relationships. AnimatedCounter and AchievementReveal present scoring and progression.
- `src/app/page.tsx`, `layout.tsx` and `cinema.css` integrate title, sound, briefing, status and result states. Audio uses original synthesized tones, filtered noise and low oscillators. Background motion pauses when the station is hidden, and the audio context suspends in a hidden tab.
- `agency.tsx`, `overlay.tsx`, `plot.tsx`, `console.tsx` and `instruments.tsx` handle the map, access forms, shared plot controls, evidence, notes and signal visuals. The existing OpenUI Renderer receives real program statements. Controls remain gated during validation. Saved first stages use a split layout for evidence access. Live composition retains its model-selected layout.
- `contracts.ts`, `game.ts`, `profile.ts`, `fixtures.ts`, `agency.ts` and `workflow.ts` carry server-validated notes, provenance, rejected pairs, receiver readings and progress. Notes use the existing owner-scoped JSONB session and action receipts. No new table, credentials, package or paid provider is required.

## Release checks

The production build was tested on loopback in installed Chrome against a separate PGlite database. Desktop, tablet, landscape and phone views included widths of 1440, 1360, 1280, 820, 768, 640, 390 and 320 CSS pixels. The title page fitted a 1280 × 720 viewport without scrolling. The mobile layout deliberately scrolls vertically.

A 100-frame requestAnimationFrame sample on the 1440 × 900 title screen averaged 60.0 fps with a 17.0 ms 95th-percentile frame interval. The optimized hero transferred 112,088 bytes in that run. The observed layout shifts without recent input summed to 0.0018 before interaction. These are single-machine lab observations from the second pass. They do not measure graphics load during every puzzle, physical phone performance or field Web Vitals.

The build, lint, type check, 39 Vitest checks and 12 Playwright checks passed. The client asset scan checked 25 files. Browser coverage included local credentials, story progression, guided branches, note persistence, image enlargement, evidence dragging, zoom, keyboard controls, interrupted UI recovery, resume, replay, owner isolation and mobile touch. A separate interaction check exercised intro skip, sound settings, password visibility, keyboard resizing and reception changes. A Vite configuration warning concerns a future default loader.

Live calls stayed disabled in this pass. The [previous provider run](refinement.md) documents real external execution before the visual changes. The UI tests run against authored layouts and the unit suite includes synthetic provider responses. Remote Google sign-in, mail delivery, real credit exhaustion, screen-reader behavior, subjective audio quality and a full WCAG audit remain outside these checks.

For release, follow the [deployment guide](agency.md). Include the local image asset, keep image optimization enabled and deploy the server and client together. Confirm the existing migrations and secrets, account origin, mail or OAuth and live provider settings on the target. Check health and a saved case before any billable live test. No environment or production database settings were changed for this pass.
