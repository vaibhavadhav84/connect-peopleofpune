# Testing strategy

Phase 00 reviews documents, links, versions and diagrams. The following checks are planned acceptance evidence. Record each result against its requirement, commit, environment, dataset and scene revision in the [tracker](IMPLEMENTATION_TRACKER.md).

## Requirements to evidence

| Coverage | Test boundary and fixtures | Pass evidence |
| --- | --- | --- |
| FR-01–03 · identity, profiles | Unit-test validation and catalogue lookup. Integration-test Nest with signed test tokens, a local JWKS fixture and real PostgreSQL. Run one hosted test-project OTP smoke in staging. | Invalid issuer, expired token, unknown key, unfinished onboarding and stale revision fail as specified. Two concurrent onboarding calls create one profile. Logout and identity switching clear cached private data. |
| FR-04–06 · world | Run deterministic input fixtures against the headless Rapier controller and shipping collider manifest. Drive two Socket.IO clients plus a rendering browser. | Match spawn/route checkpoints within a proposed 10 cm tolerance. Wall contact stops travel. Replacement sessions reject old input. The 25th member gets ROOM_FULL. Silent loss purges the avatar within 30 s. |
| FR-07–08 · discovery and consent | Database integration tests cover both directions of a pair, cursor boundaries, opt-out and direct cards. Run crossed requests and stale accepts using concurrent transactions. | Exactly one pending request, acceptance only by the recipient, no duplicates in stable page traversal, consistent filtering after changes. |
| FR-09 · durable text | Post identical and conflicting client IDs, send concurrently, drop hints, restart the API immediately after commit, then paginate history. | One row for each accepted key, order follows per-thread sequence, a retried acknowledged send keeps its ID. The receiver sees the complete timeline and no duplicate. A new connection opens an empty thread. |
| FR-10–12 · safety | Two members, a third unrelated member and two staff sessions. Interleave block/send, join/block and suspension/send while reading HTTP and recording each recipient's next snapshot. Review a report concurrently from two staff sessions. | After a block acknowledgement, fresh reads deny access and subsequent snapshots exclude the peer. A send serialized first may persist. A later send fails. Previously received evidence stays reportable. A single final decision and audit row survive a restart. |
| FR-13, NFR-05 · non-3D path | Browser journeys for keyboard, touch and screen reader. Disable WebGL, deny an asset load and simulate context loss. | Complete onboarding, card selection, connection, messaging and safety flows in HTML. Verify focus restoration, orientation changes and reduced camera motion. |
| NFR-01–03 · budgets | Use actual reference devices, the full room, the seeded directory and RTT/loss conditions in the quality targets. Instrument frame time, tick lag, request latency and commit-to-visible-message time. | Report percentiles per device/operation and cold transfer sizes. Fail the gate on a target miss. Tie a proposed budget change to measured evidence. |
| NFR-04, NFR-06–08 · data and operations | Inspect DB statistics during movement-only simulation. Exercise a backup restore, permission matrix, redacted logs, readiness, image rollback, contract diffs and clean builds. | Zero movement writes, successful timed RPO/RTO drill, privacy-denial evidence, dependency/asset inventory and a recorded deployment smoke. |

## Test data and environments

Generate accounts A and B with an open thread, C without a connection, D with a directional block and a moderator with separate credentials. Add unlisted, suspended and onboarding-incomplete variants. Use fixtures for the stable avatar catalogue and a deterministic low-cost scene. Load tests use only synthetic identities and an isolated database. Never copy production conversations or evidence into test fixtures.

Use a real PostgreSQL instance for row locking, partial indexes, migrations and history ordering. Replace external OTP delivery with a controlled fixture in ordinary CI. Validate real provider configuration and signing-key rotation in staging. Keep the game simulation testable without a DOM. Run visual and touch acceptance against production web builds with a GPU.

## Gates by change

1. **Pull request.** Run frozen install, strict typecheck, lint, affected unit/integration checks, OpenAPI diff, socket fixture validation and production build. Start both foundation processes and probe health when those workspaces exist. Check the packaged server starts with its production dependencies.
2. **Staging candidate.** Apply migrations to an empty database and to a fixture from the previous release. Run two-browser journeys, actual OTP sign-in, block/suspend propagation and a restored-backup smoke. Validate the asset ledger and scene hash.
3. **Pilot release.** Run mobile and desktop budgets, 24-member soak, keyboard/screen-reader checks and timed recovery. Product observes the first-time landmark task. Operations records version digests, dashboards and rollback evidence. An unmeasured target remains open.

If a contract changes, keep a fixture for the last shipped v1 client. A v1 client must tolerate additive response fields, and a server must continue accepting previously valid v1 requests. Test all permission checks again when widening a read projection or modifying room delivery.

## Running the live-room soak locally

Build the workspaces with the pinned Node version. Use the same PostgreSQL and Chromium prerequisites as `pnpm test:walk`. Set `SOAK_SSH_CONFIG` and `SOAK_SSH_HOST` for a **disposable Linux test guest** accessible from the host. It needs Python 3, iproute2, kernel netem, SSH stream-local forwarding and passwordless sudo inside the guest to create a fresh network namespace. Set `SOAK_RESULT` to a local JSON output path and run `pnpm test:soak`.

Only WebSocket traffic traverses the isolated TCP relay with 40 ms delay per direction and 1% kernel packet loss. Authentication and setup use loopback fixtures. The driver ramps up below the production handshake limit before timing 30 minutes with 23 synthetic walking clients and a rendered Chromium client. The browser records a peer's direction reversal after a scene render with an on-screen, moving avatar. Unobserved probes count as misses when computing p95. The harness measures PostgreSQL product-table writes, post-GC API memory, silent loss and rejoin. Console output includes heartbeat samples and Linux queue statistics. Graceful cleanup removes the temporary database and stops the processes.

For a two-minute diagnostic, run `node scripts/test-identity.mjs --soak --diagnostic`. The timing trace records input receipt, simulation, snapshot dispatch, browser receipt and visible movement on one host clock. The disposable database counts committed inserts, updates and deletes by product table using row triggers. The measurement begins after all profiles exist. The report records asynchronous database statistics separately so that delayed onboarding counters can be identified. The full 30-minute window determines acceptance.

## Connections and private messages

After a production build, `pnpm test:identity` exercises the Phase 05 social migration on disposable PostgreSQL using the runtime role. It includes competing connection requests, concurrent identical and distinct sends, role checks, exclusive sequence bounds, blocked and unrelated members, old-thread denial and reopening. Two independent Chromium sessions request, accept, exchange messages and disconnect through the account screens. `pnpm test:walk` covers avatar-card selection and dismissal in the rendered world.

## Member safety

Run `pnpm test:identity` and `pnpm test:room` against the production build. The safety fixtures cover both block directions, a concurrent send, old thread access, frozen evidence after blocking, scoped recipient checks, report retries, staff role and assurance, prohibited self-review, and competing resolutions. Browser tests exercise blocking and reporting using the HTML account screen. The local provider simulates an enrolled authenticator. Hosted authenticator enrolment and real challenge delivery require staging. The room suite verifies filtered snapshots, a join during an existing block, unblock propagation and live suspension.

## Pilot qualification

Use the pinned Node and pnpm versions, build the production workspaces, and configure the local PostgreSQL binary directory as for the identity suite. Both pilot commands provision isolated loopback services and synthetic identities.

- `pnpm test:restore` takes a physical base backup before fixture traffic, archives WAL, creates a restore point, commits later changes, terminates the disposable source API and promotes a second database to the selected point. It reapplies a pending erasure, compares product rows, checks runtime grants and verifies an idempotent message retry through the recovered API. The reported recovery time includes starting the replacement API and its authenticated checks.
- `pnpm test:pilot-load` seeds 10,000 profiles, admits 24 Socket.IO clients and schedules 1,200 commands over one minute through the local Next.js proxy. It measures directory reads, message sends and receipt of the matching message through an online peer's HTTP history after a socket hint. The recipient timing includes the send request and API read. Browser paint, hosted ingress and regional network latency require separate measurements.
- Run `sh scripts/smoke-compose.sh` on a Docker host to verify the actual release images, migrations and database permissions. The container and native suites share the serving-role grant checks.
