# System architecture

The two deployable applications are a Next.js web client and a NestJS modular monolith. One API process handles both durable member operations and a bounded live room. The browser can close the canvas and continue using its authenticated HTML inbox.

```mermaid
flowchart LR
    Member["Desktop or mobile browser"] -->|HTTPS| Edge["TLS ingress"]
    Edge -->|Pages and shell| Web["Next.js"]
    Edge -->|REST and Socket.IO| API["NestJS modular monolith"]
    Member -->|Email OTP and refresh| Auth["Supabase Auth"]
    API -->|Signing keys| Auth
    API -->|Prisma with pg adapter| DB[(PostgreSQL)]
    Member -->|Versioned GLB and textures| CDN["Static asset origin and CDN"]
    API -->|Bundled collider manifest| Room["In-process Rapier room"]
    API -->|Redacted Pino events| Logs["Operations telemetry"]
```

## Ownership and critical paths

| Boundary | Owns | Collaboration |
| --- | --- | --- |
| Web | Next.js routes, Tailwind HTML, input, rendered frames, local prediction. Zustand holds local UI choices. TanStack Query caches authorised HTTP reads per signed-in subject. | R3F loads inside a client-only boundary. Event handlers invalidate queries. Clear the cache on identity change or access loss. |
| Identity and profiles | Subject mapping, account status and role, onboarding, appearance and search projection. | Supabase Auth verifies email. Nest validates tokens and resolves local roles. Profile data remains in the application's private schema. |
| Relationships | Ordered member pair, pending/connected state, directional block policy and the transition that opens or closes a thread. | All pair-sensitive writes lock the same pair row. Exposes visibility and messaging eligibility to other features. |
| Messaging | Conversation lifecycle and ordered durable text. | REST commands commit data through Prisma. A post-commit socket hint prompts authorised clients to fetch it. |
| Safety | Reports, report-scoped evidence, review audit and suspension. | Revokes live participation on suspension, shares effective account state with access guards. |
| World and realtime | Manifest revision, input validation, room capacity, server ticks, per-recipient snapshots, socket identity and reconnect. | Preloads block and status policy and refreshes it on changes. The simulation clock performs zero database calls. |

For a connection acceptance, one database transaction verifies the pair, increments its version and opens a conversation. Socket delivery occurs after commit. A dropped hint costs immediacy. A subsequent REST read still returns the accepted state. Movements take the in-memory path from input to physics step to filtered snapshot. The [realtime design](REALTIME_ARCHITECTURE.md) describes the different failure modes.

## Architecture decision records

The owner accepted this Phase 00 design baseline for foundation work on 2026-12-07. Later product and capacity assumptions retain their review gates.

| ID | Context and decision | Consequence | Reconsider when |
| --- | --- | --- | --- |
| ADR-001 | A small team needs atomic social updates and one world. Use feature modules in one long-running NestJS process and one PostgreSQL database. | REST and socket policies share a transaction boundary and a release. A process restart interrupts the room. | Room CPU starves durable endpoints at the measured pilot load. |
| ADR-002 | Walking produces transient data up to 20 times per second per member. Use an authoritative in-memory room with client prediction and a shared static collider revision. | Restarts reset positions. Rate limits and server physics bound movement. There is no movement table or write queue. | A product need for durable checkpoints or multiple rooms is established. |
| ADR-003 | Auth and social data have different lifecycles. Use Supabase verified subjects and server-owned application tables accessed through Prisma. | Separate credentials, one central authorisation policy and an explicit account-erasure workflow. | Provider availability, residency or identity portability changes. |
| ADR-004 | Connections, blocks and sends can race. Serialize by canonical pair and use an ordered message sequence plus client send ID. Deliver durable writes via HTTP and socket hints after commit. | A busy pair contends locally. Clients can recover from duplicates, lost hints and process restarts. | Multi-process notification latency exceeds the service target despite catch-up. |
| ADR-005 | The browser and backend ship independently. Specify v1 OpenAPI routes and versioned socket events before handlers. Validate at both ingress boundaries using Zod. | Contract changes need compatibility fixtures and coordinated retirement. Keep transport contracts independent of database models. | A breaking consumer change requires a parallel v2. |
| ADR-006 | Mobile devices and independent art ownership constrain scene size. Use an original, versioned Hinjewadi asset pack with simple colliders and an HTML social path. | The same networking journey works after a GPU failure. Art exports, licence evidence and performance budgets become release inputs. | A second world or a measured device constraint requires changing the manifest format. |

## Dependency baseline

Metadata review on 2026-12-07. The numbers below are stable candidates for the indicated slices. Checks compare package manifests, required peer ranges, Node engines and upstream support tables. Installation, native/WASM loading, transitive resolution and build verification belong to the first phase using each group.

| Group | Candidate versions | Evidence and compatibility decision |
| --- | --- | --- |
| Runtime and workspace | Node 24.23.0 LTS, pnpm 12.26.0, Turbo 2.11.14 | Node 24 meets the Next, Nest, Supabase and Prisma 7 requirements. Turbo lists pnpm 8+ as stable. Check lockfile parsing with the selected pnpm in CI. [Node releases](https://nodejs.org/en/about/previous-releases) · [Node archive](https://nodejs.org/en/download/archive/v24.23.0) · [Turbo support](https://turborepo.dev/docs/support-policy) · [pnpm manifest](https://registry.npmjs.org/pnpm/12.26.0) · [Turbo manifest](https://registry.npmjs.org/turbo/2.11.14) |
| Web and compiler | Next 16.5.0, React and React DOM 19.3.1, TypeScript 5.9.3 strict | Next requires Node ≥20.9 and accepts React 19. React DOM requires React ^19.3.1. TS 5.9.3 satisfies Prisma ≥5.4 and the Nest OpenAPI adapter's ^5.5 or ^6 range. TS 7 is outside that intersection. [Next](https://registry.npmjs.org/next/16.5.0) · [React DOM](https://registry.npmjs.org/react-dom/19.3.1) · [TypeScript](https://registry.npmjs.org/typescript/5.9.3) |
| UI and data | Tailwind CSS and its PostCSS plugin 4.3.5, Zustand 5.1.0, TanStack React Query 5.108.6, Zod 4.6.7 | Match Tailwind/plugin patches. Zustand accepts React ≥18 and Query accepts React 18 or 19. Keep Zod schemas serialisable where used to describe wire data. [Tailwind adapter](https://registry.npmjs.org/@tailwindcss%2fpostcss/4.3.5) · [Zustand](https://registry.npmjs.org/zustand/5.1.0) · [Query](https://registry.npmjs.org/@tanstack%2freact-query/5.108.6) · [Zod](https://registry.npmjs.org/zod/4.6.7) |
| Rendering | Three 0.187.0, Fiber 9.8.2, Drei 10.7.9, React Three Rapier 2.2.0, Rapier 3D compat 0.19.2 | Fiber's declared React range is ≥19 and <19.4. Drei and the Rapier wrapper require Fiber 9 and Three ≥0.159. Pin the server simulation to the wrapper's exact Rapier dependency. Verify a real GLB and WASM step on both platforms. [Fiber guidance](https://r3f.docs.pmnd.rs/getting-started/installation) · [Fiber manifest](https://registry.npmjs.org/@react-three%2ffiber/9.8.2) · [Drei](https://registry.npmjs.org/@react-three%2fdrei/10.7.9) · [Rapier wrapper](https://registry.npmjs.org/@react-three%2frapier/2.2.0) |
| API and sockets | Nest core/common/platform-express/websockets/platform-socket.io 12.6.3, Nest Swagger 12.1.3, Socket.IO client/server 4.8.4, Pino 10.4.0 | Keep the Nest runtime family aligned. Its socket adapter depends on 4.8.4. Resolve required RxJS and reflect-metadata peers at installation. Serve the reviewed OpenAPI document. [Core](https://registry.npmjs.org/@nestjs%2fcore/12.6.3) · [Socket adapter](https://registry.npmjs.org/@nestjs%2fplatform-socket.io/12.6.3) · [Swagger peers](https://registry.npmjs.org/@nestjs%2fswagger/12.1.3) · [Pino](https://registry.npmjs.org/pino/10.4.0) |
| Persistence and auth | PostgreSQL 17.12, Prisma CLI/client/adapter-pg 7.10.1, Supabase JS 2.120.0 | PostgreSQL 17 is supported. Use the Prisma 7 PostgreSQL adapter and explicit generated-client output, with ESM build checks in Nest. The observed CLI latest tag resolved to 8.0.0-rc.40. Select stable 7.10.1 explicitly. Supabase JS requires Node ≥22. [PostgreSQL support](https://www.postgresql.org/support/versioning/) · [Prisma requirements](https://www.prisma.io/docs/orm/v7/reference/system-requirements) · [Prisma CLI](https://registry.npmjs.org/prisma/7.10.1) · [Client](https://registry.npmjs.org/@prisma%2fclient/7.10.1) · [Adapter](https://registry.npmjs.org/@prisma%2fadapter-pg/7.10.1) · [Supabase](https://registry.npmjs.org/@supabase%2fsupabase-js/2.120.0) |
| Authoring and contracts | Blender 5.2 LTS, glTF 2.0 / GLB, OpenAPI 3.1.2 | Blender is an offline authoring tool. Validate exported features with the actual loader. Pin the schema dialect for diffs. [Blender LTS](https://www.blender.org/download/lts/) · [Khronos glTF](https://www.khronos.org/gltf/) · [OpenAPI 3.1.2](https://spec.openapis.org/oas/v3.1.2.html) |
| Operations | Docker with Compose v2-compatible services, GitHub Actions | At adoption select supported daemon/runner versions, stable images by digest and actions by reviewed commit SHA. Build the same Linux/Node target for test and deployment. |

Before each install, re-read the exact manifests, compare required and optional peers, advisories and supported patches, and pin the agreed graph in that workspace. Record differences here. Reject a prerelease, peer override or additional runtime service unless a reviewed ADR explains the need. A successful strict-peer install, production build and slice smoke are the compatibility evidence for promotion.

### Phase 01 resolved dependencies

Node 24.23.0 and pnpm 12.26.0 are pinned. The registry manifests were rechecked before resolution with required peers enforced and automatic peer installation disabled. The following inventory covers direct runtime and development packages. Each tool runs on the pinned Node runtime.

| Owner | Resolved packages and reason | Licence and required compatibility |
| --- | --- | --- |
| Root | Turbo 2.11.14 runs workspace tasks. Biome 2.6.10 lints source, including server-import restrictions. | Turbo MIT, Biome MIT OR Apache-2.0. Biome requires Node ≥14.21.3. [Turbo](https://registry.npmjs.org/turbo/2.11.14) · [Biome](https://registry.npmjs.org/@biomejs%2fbiome/2.6.10) |
| Web | Next 16.5.0, React and React DOM 19.3.1 serve the shell. Tailwind and its PostCSS plugin 4.3.5 compile styles through PostCSS 8.5.34. | MIT throughout. React DOM accepts ^19.3.1 and Next accepts React 19. A module-resolution check verified one renderer pair. [Next](https://registry.npmjs.org/next/16.5.0) · [PostCSS](https://registry.npmjs.org/postcss/8.5.34) |
| API | Nest core, common and platform-express 12.6.3 serve probes. RxJS 7.8.2 and reflect-metadata 0.2.2 satisfy Nest's required peers. Pino 10.4.0 records redacted startup and failure events. | Nest and Pino MIT, RxJS and reflect-metadata Apache-2.0. Nest core requires Node ≥20 and its adapters require matching major 12. [Nest peers](https://registry.npmjs.org/@nestjs%2fcore/12.6.3) · [RxJS](https://registry.npmjs.org/rxjs/7.8.2) · [reflect-metadata](https://registry.npmjs.org/reflect-metadata/0.2.2) |
| Contracts and API | Zod 4.6.7 parses response shapes and server environment. Node's test runner checks the OpenAPI v1 fixtures. | Zod MIT, no required peers. [Zod](https://registry.npmjs.org/zod/4.6.7) |
| Web, API and contracts | TypeScript 5.9.3 compiles each workspace. Web and API use Node declarations 24.19.4. Web uses React declarations 19.3.3 and DOM declarations 19.3.0. | TypeScript Apache-2.0, type declarations MIT. DOM declarations require React declarations ^19.3.0. [TypeScript](https://registry.npmjs.org/typescript/5.9.3) · [React DOM types](https://registry.npmjs.org/@types%2freact-dom/19.3.0) |

The foundation lockfile passed the registry audit on 2026-12-07. Next.js announced a security release scheduled for 15 December. Review the published advisories and applicable patch before a hosted release. [Next.js release notice](https://nextjs.org/blog/upcoming-nextjs-security-release-december-2026) · [Nest advisories](https://github.com/nestjs/nest/security/advisories)

### Phase 02 resolved dependencies

The API uses Prisma CLI/client/pg adapter 7.10.1 for PostgreSQL and jose 6.3.0 for signature verification. The web workspace uses Supabase JS 2.120.0 and TanStack React Query 5.108.4. Playwright 1.65.2 runs the browser acceptance test. These stable releases passed the Node 24 strict-peer resolution. The Prisma packages and Playwright use Apache-2.0. The other packages use MIT.

**ADR-007 · 8 December 2026 · implemented.** Scope a transitive override to `@prisma/config@7.10.1>effect` to select the fixed Effect 3.22.1 release. The original CLI graph used affected 3.20.0. Generation and migration tests exercise this override. Remove it once Prisma ships a patched dependency. [Upstream advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw)

**ADR-008 · 9 December 2026 · implemented.** Use Rapier 3D compat 0.19.2 directly inside world-data so the browser and future room can call the same controller without a React runtime. Fiber 9.8.2, Drei 10.7.9 and Three 0.187.0 render the scene. The strict-peer lockfile and production browser walk exercise this combination. Revisit the optional React physics wrapper if a later scene needs independently simulated interactive bodies.

**ADR-009 · 9 December 2026 · implemented.** The Nest service attaches Socket.IO 4.8.4 to the API HTTP listener and owns the room lifecycle. The web workspace uses the matching 4.8.4 client. Both packages use MIT and declare Node ≥10. The pinned Node 24 workspace passed strict-peer resolution, type checking and production builds. The server accepts short-lived bearer tokens and uses the same verified-email check as REST. Revisit transport fallback and room assignment if deployment requires polling or multiple API replicas.

**ADR-010 · 10 December 2026 · map-backed surroundings.** Serve a reviewed Hinjawadi Phase 1 OpenStreetMap snapshot from the web app. Project the ways into local metres and batch the extruded buildings, streets and green spaces into one static mesh. The original promenade keeps its existing collision manifest and multiplayer spawn. A map refresh can therefore change the visual surroundings independently of movement. A future expansion of the playable boundary requires a matching collider revision and route tests. The [map ledger](../../assets/hinjewadi/map/README.md) records the source, attribution, licence and height assumptions.

**ADR-011 · 10 December 2026 · room snapshot cadence.** Publish a volatile snapshot on each 50 ms simulation tick while the transport is writable. Waiting for alternate ticks cost 55 ms p95 in the instrumented baseline. Reuse the pose list across recipients in the current shared-visibility room, round transmitted positions to millimetres and negotiate WebSocket compression for larger frames. Simulation retains full precision. Recipient-specific visibility filtering must precede delivery when blocking is introduced. Revisit bandwidth and compression CPU if the room capacity changes.

**ADR-012 · 10 December 2026 · connection periods and private messages.** Keep one revisioned row per ordered member pair. Accepting creates a fresh conversation and disconnecting timestamps its closure. Serialize changes and sends on the pair row. Each committed message has a per-conversation sequence and a sender-scoped retry key. Send content-free Socket.IO notifications after commit and recover missed events through authorised HTTP history reads. This keeps the existing modular monolith and requires no new dependency.

**ADR-013 · 11 December 2026 · member safety.** The modular monolith serialises block changes on the same database pair lock used for connection and message mutations. The single room process applies committed visibility changes before acknowledging the block. Each joining player loads both directions of blocking, and a policy change during admission requires retry. Movement ticks use in-memory recipient filters. Scaling the room across processes requires cross-process revocation with acknowledgement.

Freeze the reported card or received message at submission. Key report retries by reporter and client key, compare the normalised payload fingerprint, and disclose only a receipt. Resolve a case once with an insert-only audit row in the same transaction as closure and suspension. Moderator role comes from PostgreSQL and elevated assurance comes from the verified provider token.
