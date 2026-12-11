# Development roadmap

## Phase gates

| Phase | Depends on | Deliverable | Exit evidence |
| --- | --- | --- | --- |
| 00 · Requirements and architecture | Repository baseline | Requirements, boundaries, diagrams, contract drafts, risk register and foundation proposal | All requested documents cross-linked and reviewed for internal consistency. Phase 01 presented to owner. |
| 01 · Foundation | Owner review of this plan | Reproducible workspace, minimal web/API shells, shared strict config, initial contract checks, local containers and CI | Clean setup, build and smoke evidence below. |
| 02 · Identity and profiles | 01 | Supabase OTP, private PostgreSQL schema, Prisma migrations, onboarding, avatar presets and profile editing | FR-01–03 with real staging sign-in, authorisation and concurrent onboarding evidence. |
| 03 · Hinjewadi and controls | 01, profile/asset contracts from 02 | Original local world, licensed export manifest, camera, inputs, collision and fallback shell | Three-landmark route and cold-load/frame sample on both device classes. |
| 04 · Live world | 02–03 | Authenticated room, authoritative simulation, visibility filter, snapshot and reconnect | FR-04–06, full-room soak, disconnect recovery and zero movement writes. |
| 05 · Discovery and communication | 02, 04 | Directory, connection state machine, conversations, durable messages and access checks | FR-07–09, concurrent request/send, missed-hint recovery and connection close/reopen. |
| 06 · Member safety | 04–05 | Block management, reporting, moderation and immediate visibility revocation across all surfaces | FR-10–13, access matrix, audit, report-scoped evidence and block/send race. |
| 07 · Pilot readiness | 02–06 | Mobile, accessibility, load, recovery and release qualification | NFR-01–08, staffing and retention decisions, restore drill and product acceptance. |

Keep incomplete social slices in isolated development/staging until blocking and moderation work end to end. The [tracker](IMPLEMENTATION_TRACKER.md) records delivery status. A phase dependency can provide a contract before its runtime is complete.

## Phase 01 foundation plan for review

**The owner approved this plan on 7 December 2026.** The scope ends at a bootable shell and a checked health contract. Authentication, product tables, live sockets, world assets and user journeys first appear in later phases.

| Order | Change after approval | Verification and output |
| --- | --- | --- |
| 1. Toolchain and dependency review | Recheck the [matrix](architecture/SYSTEM_ARCHITECTURE.md#dependency-baseline), upstream advisories and engine/peer intersections. Pin Node 24 LTS and pnpm in repository configuration. Select only foundation packages and necessary peers. | Produce a short resolved version list with source links. Reject unresolved required peers or prereleases. The observed local Node 25 line needs a project-specific switch. |
| 2. Workspace | Create root manifests, `apps/web`, `apps/api`, `packages/tsconfig` and `packages/contracts`. Wire Turbo dependency ordering, package exports, environment examples and ignore rules. | From a clean checkout, pnpm finds the four workspaces and resolves one copy of the React/DOM pair. Commit a reviewed lockfile as part of the later foundation change. |
| 3. First contract | Specify the health probe in OpenAPI, add a valid/invalid schema fixture and the minimal Zod boundary. Define v1 contract ownership and a breaking-change check. | A valid fixture passes and a required-field removal is caught by the check. |
| 4. Entry points | Add a minimal Next.js/Tailwind home shell and NestJS bootstrap with redacted Pino startup logs and health probes. Configure strict TypeScript separately for browser and Node. | Both production builds start. Home returns 200, liveness returns the documented JSON, and readiness changes during drain. Required invalid configuration fails before listen. |
| 5. Local infrastructure | Add Docker/Compose definitions for the web/API shells and a pinned PostgreSQL service accessible only on the local/private network. Keep DB credentials injected and document local setup. | Compose builds from the pinned toolchain, serves both shells and verifies PostgreSQL readiness. An empty database contains zero product tables. |
| 6. CI and handover | Describe and add GitHub Actions checks for frozen install, lint, typecheck, contract validation, build and smoke. Run the equivalent tasks locally. Record evidence, remaining compatibility checks and Phase 02 entry dependencies. | A second frozen install leaves the lockfile identical. A clean runner can execute all checks without production secrets. Record hosted CI results when the owner authorises publishing the change. |

**Package boundary.** Install Next, React/DOM, Tailwind and its build adapter, Nest core/common/HTTP adapter and required peers, Pino, Zod and the workspace/build/test tools used by these steps. Defer Prisma and Supabase clients to 02, renderer/physics to 03 and Socket.IO to 04. Add Zustand and Query when a feature consumes their state or caching. Evaluate OpenAPI tooling against the selected dialect before introducing an adapter.

**Review decisions.** The owner can approve the foundation independently of hosted-region selection, pilot hardware procurement, the 24-member cap and retention periods. Those assumptions have later validation gates. A deployment account, live secrets or an upstream source checkout are unnecessary to start the approved local plan.

**Exit condition.** Attach tool versions, frozen-lock check, contract validation, clean build and smoke results to the tracker. Record hosted CI separately. Request review of Phase 02 after these checks.

## Phase 02 entry review

The authorised Phase 02 slice covers verified email OTP, subject-to-member mapping, versioned Prisma migrations, idempotent onboarding, preset avatars and profile editing. Begin with contract review and synthetic identities. A separate Supabase staging project, approved redirect origins, a test mailbox and issuer configuration are needed for the real OTP acceptance run. The exit evidence is FR-01–03, including concurrent onboarding, stale profile edits, sign-out cache clearing and unauthorised access checks.

## Phase 03 entry review

Build the original Hinjewadi blockout and validate a three-landmark route, desktop and touch controls, shared collider data and the HTML fallback. Review the engine dependency pins, device availability and initial asset budget before implementation. The live room remains in Phase 04.

## Phase 05 entry review

Start local work with FR-07 member discovery. Define the directory response and cursor, implement the read query against onboarded profiles, and verify pagination, private-field exclusion and visibility with independent member sessions. Next implement the FR-08 connection transitions with concurrent opposite-direction requests and retry tests. Add FR-09 durable messaging once connection access is enforced. Verify send retries, history pagination, reconnect recovery and revocation before exposing messaging to members. Hosted OTP, physical-device testing and cross-surface safety remain pilot gates.
