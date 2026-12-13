# Implementation tracker

Snapshot on 8 December 2026. The baseline on `feature/project-foundation` at `aa3c934` consisted of a 17-byte README. The owner approved the Phase 00 design and authorised local Phase 01 implementation.

| Phase | Status | Evidence or next gate |
| --- | --- | --- |
| 00 · Requirements and architecture | Accepted | [Document index](../README.md), [ADRs and dependency evidence](architecture/SYSTEM_ARCHITECTURE.md), [ERD](database/DATABASE_SCHEMA.md), [HTTP](api/API_SPECIFICATION.md) and [socket contracts](api/WEBSOCKET_CONTRACTS.md). |
| 01 · Foundation | Verified locally | Native and Linux container checks below. The hosted Actions run awaits publication. |
| 02 · Identity and profiles | Implemented, verified locally, hosted OTP pending | [Entry scope and dependencies](DEVELOPMENT_ROADMAP.md#phase-02-entry-review), FR-01–03. |
| 03 · Hinjewadi and controls | Implemented locally | Original Blender export, shared Rapier controller and HTML guide. Physical-device performance and resident review pending. |
| 04 · Live world | Locally verified | Both mapped-scene soak checks passed on repeat. See the measurements below. |
| 05 · Discovery and communication | Verified locally | Directory and avatar cards, connection transitions, private history, retry and access tests passed. Member safety verification is recorded below. |
| 06 · Member safety | Verified locally | FR-10–13. PostgreSQL, Socket.IO, HTML member and moderator browser journeys passed. Hosted assurance remains a pilot gate. |
| 07 · Pilot readiness | In progress · public pilot on hold | [Qualification results and outstanding release gates](verification/PHASE_07_PILOT_READINESS.md). |

**Phase 00 verification.** The deliverable inventory contains 17 Markdown files. Local links and heading anchors resolve, the contract examples parse as JSON, and all five Mermaid diagrams render to SVG with Mermaid 11.12.2, including the ER diagram. The version matrix records registry and upstream checks. Runtime, device and load tests begin with the phases that introduce those components.

## Phase 01 verification

| Check, 7 December 2026 | Observed result |
| --- | --- |
| Toolchain and install | Node 24.23.0, pnpm 12.26.0, Turbo 2.11.14. Four workspaces. Two frozen installs in a clean source copy preserved lockfile SHA-256 `840220ac39d7780811b8fab661aad07de8d808bb37ffb455473922975a581a81`. React and React DOM 19.3.1 resolve the same React instance. Registry audit reported zero known advisories. |
| Source and contracts | `pnpm lint` and `pnpm typecheck` passed. All three `pnpm test:contracts` cases passed. Removing the required status field in a disposable copy failed the compatibility check as expected. |
| Production entry points | `pnpm build` and `pnpm smoke` passed on macOS arm64. Served the home page and compiled Tailwind CSS. Invalid API_PORT exited 1. Liveness returned 200/ok, readiness returned 200/ready and switched to 503/unavailable on SIGTERM while liveness still returned 200. |
| Developer setup | The committed foundation at `1619f46` passed an offline frozen install, all native checks and production smoke from a fresh Git archive. With the installed nvm runtime, `pnpm dev` served the web on port 3000 and API readiness on 3001. Next's generated local guidance is excluded from version control and the image context. |
| Container integration | `sh scripts/smoke-compose.sh` passed in a temporary Linux arm64 VM with Docker Engine 29.10.1 and Compose 5.8.1. Both production images built from the pinned digest. All three services became healthy, both HTTP probes and the page passed, and a SQL query returned zero product tables in PostgreSQL 17.12. |
| Hosted CI | [Foundation workflow](../.github/workflows/foundation.yml) runs frozen install, lint, typecheck, contracts, build, native smoke and Compose smoke on Ubuntu. A GitHub-hosted result is pending the owner's decision to publish. |

## Risks, assumptions and blockers

| ID | Risk or assumption | Mitigation and evidence to close | Accountable role / due |
| --- | --- | --- | --- |
| R1 | Stable releases do not guarantee a working dependency graph. Prisma CLI latest resolved to an RC and TS 7 exceeds the selected Nest Swagger peer range. | Pin explicit stable candidates. Verify strict-peer resolution and production-image smoke before adopting each group. | Platform / 01 and each first-use phase |
| R2 | Mobile GLB decoding, GPU memory and WASM startup may exceed the first-playable or frame budgets. | Measure the greybox and one real export on named phones, cap critical bytes and render detail, retain HTML fallback. | Engine + QA / 03 |
| R3 | Asset visual mesh and collider revisions may diverge between client and server. | Bind both to one immutable manifest, reject mismatched joins, replay the same movement fixture on both runtimes. | Engine / 03–04 |
| R4 | A single India-region room may saturate the API event loop or drop all occupants during a release. | Measure tick lag plus HTTP latency under the 24-member soak, set drain/rejoin behaviour and profile before a scaling ADR. | Backend + operations / 04 |
| R5 | Block or suspension racing with a send, join or cached profile can disclose a peer. | Canonical locks, private hints, current authorisation on reads, per-recipient snapshots and concurrency tests. | Backend + safety / 04–06 |
| R6 | Hints can be lost after a durable commit. Retries can duplicate messages. | Per-thread sequence, client key, catch-up on reconnect/focus and bounded foreground polling. Demonstrate crash-after-commit recovery. | Messaging / 05 |
| R7 | Art provenance or neighbourhood recognition is insufficient. | Use original source files and licence ledger. Have local reviewers walk the three-landmark route and flag misleading cues. | Art + product / 03 |
| R8 | Public upstream code and per-asset licence could not be verified through the supplied repo endpoint. | Use concept-level inspiration. Track authorship and licences independently. Any later third-party inclusion needs specific evidence. | Architecture + art / before reuse |
| R9 | Hosting region, budget, backups, owner on call and auth email delivery remain unconfirmed. | Compare staging RTT, OTP success and forecast pilot costs. Time a real restore, name an operator and alert recipient. | Operations / staging and 07 |
| R10 | Directory consent, evidence retention, account erasure, participant eligibility and moderation coverage need owner decisions. | Review first-entry copy, data lifecycle, staff access, escalation/response coverage and deletion handling before inviting the public. | Product + safety / 06–07 |
| R11 | Browser auth storage and issuer key rotation can affect access across HTTP and existing sockets. | Exercise CSP, expiry, key rotation, logout, suspension and redaction with staging credentials. | Identity / 02 and 06 |

**Current gate.** Phase 03 local implementation is authorised. Phase 04 is authorised. The owner deferred the staging OTP run. The foundation, Prisma and Supabase SDK dependency groups passed their local build and integration checks. The 3D and realtime dependency groups have passed their local builds. Recheck the announced December Next.js security release before hosting. Rendering performance, room capacity and recovery times remain pilot targets.

## Updating this tracker

Move a phase from proposed to authorised, in progress, verified and released as applicable. Record the date, reviewer, requirement IDs, commit or artifact digest, commands/test evidence, exceptions and next gate. Keep open decisions visible until the named role supplies evidence. Link architectural changes to the [decision register](architecture/SYSTEM_ARCHITECTURE.md#architecture-decision-records).

## Phase 02 verification

On 8 December 2026 the local API suite applied the real migration to disposable PostgreSQL and verified signed identity, signing-key rotation, confirmed email, suspended-account denial, private runtime grants, eight simultaneous onboarding requests with one creation, and conflicting revision updates with one winner. A mobile Chromium browser exercised the Supabase SDK with a loopback auth fixture, including invalid and valid OTP, session refresh, avatar selection, profile persistence, sign-out during a provider error and account switching. Hosted delivery remains pending a staging project and test mailbox.

The production Compose stack passed on Linux arm64 with PostgreSQL 17.12. The migration upgraded a disposable Phase 01 volume and replayed with the inserted member and database metadata intact. The runtime login passed the column-level privilege checks. Both services became healthy, the anonymous member request returned 401 and the web container served the avatar preview. The frozen install, lint, typecheck, four contract tests, production build and native smoke checks also passed.

## Phase 03 verification

On 9 December 2026 the production build, lint and three headless world tests passed. Chromium 158 on an M1 Pro MacBook Pro completed the campus gate, tea stall and transit stop route with a keyboard and with emulated touch. The browser suite checked incomplete-profile denial, leaving and re-entering, WebGL context loss, disabled WebGL and returning to the member account. The shared controller tests checked wall contact, normalized speed and camera clearance. A single cold sample for each input mode under 10 Mbps and 80 ms emulated latency loaded about 1.39 MB of resource bodies. Physical iPhone 12, Pixel 6a and reference desktop measurements, resident recognition and the later full-room performance gate remain open.

## Phase 04 first multiplayer milestone

Two independent Chromium sessions using keyboard and emulated touch entered the same room, saw the other walker on the promenade and at the tea stall, and completed the transit-stop route. The Socket.IO integration test covered acknowledged inputs, disconnection, replacement, rejoin and a full 24-member room rejecting the next join. The loaded-room and silent-loss results are recorded below. Reference-device measurements remain open. Hosted staging and resident review retain their previous gates.

## Phase 04 mapped-scene soak · 10 December 2026

From 15:26 to 15:56 IST, 23 protocol clients and one Chromium 158 rendering client walked in the mapped Hinjawadi scene. Linux netem applied 40 ms delay per direction and 1% packet loss. A five-ping check averaged 80.9 ms RTT. The harness completed the measurement window and returned a failed acceptance assertion. [Raw measurements](verification/phase-04-soak-2026-12-10.json)

| Check | Observed | Assessment |
| --- | --- | --- |
| Occupancy and movement | Minimum sampled roster 24, all 24 moved | Passed |
| Remote input to rendered movement | p95 264 ms, all 1,354 probes rendered | Missed 250 ms target by 14 ms |
| Product-table writes during measured window | Aggregate PostgreSQL statistics increased by 4 rows | Zero-write gate unverified. The counter includes all product tables and does not identify the statements or distinguish delayed setup statistics. |
| Silent disconnect and rejoin | Removed in 24.845 s, replacement had a new session and one avatar | Passed 30 s target |
| Memory after drain and forced GC | Heap used fell from 35.11 to 34.51 MiB. Process RSS went from 192.64 to 192.98 MiB. | Some heap was released. One drain cannot establish absence of a leak. |

Before sign-off, attribute writes by table and operation with an isolated post-onboarding baseline, profile the input-to-render timing, and repeat the same 30-minute run.


## Phase 04 repeat verification · 10 December 2026

The [two-minute baseline](verification/phase-04-soak-diagnostic-2026-12-10.json) reproduced 267 ms p95 across 90 probes. Tick-to-snapshot dispatch took 55 ms p95 and receipt-to-visible movement took 120 ms p95. The server now shares one millimetre-rounded pose list per simulation tick, offers WebSocket compression and emits at up to 20 Hz. The browser uses faster frame-rate-independent smoothing for remote avatars.

In the [30-minute repeat](verification/phase-04-soak-verified-2026-12-10.json), all 24 participants moved and the minimum sampled roster was 24. Remote movement reached the screen in **188 ms p95** across 1397 probes (0 missed). Silent removal took 15.442 seconds and rejoin produced one avatar with a fresh session.

A transactional audit recorded 24 member inserts and 24 profile inserts before measurement and **zero product-row writes** during movement. The original four aggregate increments cannot be attributed retrospectively. This closes both local soak checks. Hosted OTP delivery, physical-device budgets and resident recognition retain their separate verification gates.

## Phase 05 directory verification · 10 December 2026

Onboarded members can open People directory from their account, search a name or headline, page through listed peers and expand a public profile card. The runtime role can read the block relation for visibility checks. Block management and live-world safety propagation remain Phase 06 work.

A disposable PostgreSQL run applied both migrations. Independent authenticated API sessions verified tied-name pagination, literal prefix search, actor/filter cursor binding, private-field exclusion, suspension, either direction of blocking and immediate unlisting on the next read. Mobile Chromium exercised the account entry point, search, result expansion and empty state through the web proxy. The production build, strict typecheck and contract suite passed. Lint exited successfully with warnings.

## Phase 05 avatar selection · 10 December 2026

Two independent Chromium sessions joined the same Hinjewadi walk with unlisted profiles. A desktop mouse click and an emulated mobile tap on the other rendered avatar each opened its public card. Both members dismissed it and completed the landmark route. Keyboard users can choose a walker outside the canvas. The API suite verified unlisted peer access, public field projection, suspended-account denial and symmetric block checks. Live avatar removal on block remains part of Phase 06.

## Phase 05 connections and messaging · 10 December 2026

Members can request a connection from directory or live-avatar cards and manage incoming and outgoing requests in **Connections and messages**. Mutual acceptance opens private messaging. Disconnecting closes access and accepting a later request opens an empty conversation.

The production build, strict typecheck, contract tests, local identity/API suite and two-browser walk passed. Lint completed with warnings. Concurrent opposite requests produced one pending request and one stale-version response. Two simultaneous sends with one retry key returned one message. Concurrent distinct sends produced ordered sequence numbers. Unrelated members, blocked pairs and former participants could not read the thread. Two browser contexts verified request, acceptance, replies and closure through the production web proxy.

Evidence is local. Hosted OTP and reference-device gates are still pending. Phase 06 owns member-facing block management, live visibility revocation, reporting and moderation before pilot release.

## Phase 06 member safety · 11 December 2026

Blocking ended the open conversation and excluded both members from each other’s live snapshots. A join while blocked returned a filtered initial snapshot. Removing one of two reciprocal blocks retained concealment. Removing the last block left the pair disconnected. A simultaneous send either committed before closure or was denied, and subsequent sends and history reads were denied.

A recipient reported a received message after blocking. An unrelated member could not submit that evidence. An identical report retry returned the original receipt. The API denied staff reads with only one of the required role and signed assurance claims. A reviewer could not resolve their own submission. Competing resolutions produced one closure and one conflict. The room integration test verified a moderator suspension ended an active session.

With WebGL disabled, two Chromium sessions connected, exchanged messages, reported a message, blocked and unblocked. A separate moderator completed the SDK authenticator challenge against the local provider fixture, inspected the reported evidence and dismissed the case. Production build, strict typecheck, eight contract tests, identity and room suites passed. Lint completed with warnings. Hosted OTP, staff authenticator provisioning and real provider verification remain pending. Phase 07 covers pilot qualification.
