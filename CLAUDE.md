# Working in connect-peopleofpune

Read the [tracker](docs/IMPLEMENTATION_TRACKER.md) for the authorised phase and the [roadmap](docs/DEVELOPMENT_ROADMAP.md) for its exit criteria. The owner approved Phase 02 identity and profiles with local verification. Hosted OTP delivery is pending. Phase 03 local exploration is authorised. Phase 04 live-room implementation is authorised. Push to GitHub only on an explicit instruction.

## Making a change

1. Locate the requirement ID and the feature owner in the [module map](docs/architecture/FOLDER_ARCHITECTURE.md). Keep business rules in the owning feature. A controller, gateway or React component translates input and calls the use case.
2. For observable changes, revise the [HTTP](docs/api/API_SPECIFICATION.md) or [socket contract](docs/api/WEBSOCKET_CONTRACTS.md) and its examples first. In implementation phases, update the versioned machine-readable contract, validator and compatibility tests in the same change.
3. Use strict TypeScript. Parse external data as unknown, validate it with Zod, and infer transport types. Keep Prisma records, secret configuration and Supabase tokens out of shared client types. Introduce an interface when a real caller needs a boundary.
4. Use pnpm workspaces and Turbo once the foundation exists. Before adding a dependency, record the reason, stable version, engines, required peers, licence and owning workspace. Check against the [compatibility matrix](docs/architecture/SYSTEM_ARCHITECTURE.md#dependency-baseline). Review the lockfile and keep a single React renderer pair.
5. Review database constraints and privacy for any cross-member operation. Use the same policy for REST and sockets. Keep transforms, input streams and room membership in memory. Use environment-injected credentials and synthetic test identities.
6. For a new asset record creator, origin, licence evidence, allowed uses, modifications, attribution and exported file digest. Keep original art and credits together. An unresolved licence blocks the asset.
7. Verify the affected acceptance criteria. Follow the [testing strategy](docs/TESTING_STRATEGY.md), record evidence and remaining uncertainty in the tracker, and update the decision register when a trade-off changes.

## Decision history

Architecture decisions live in the [ADR register](docs/architecture/SYSTEM_ARCHITECTURE.md#architecture-decision-records). Add the next ID, date, status, context, decision, consequences and reconsideration trigger. Supersede a prior record by linking its successor and preserving the original rationale. A design proposal, a verified implementation and a released feature are separate tracker states.

For future world and social features, review People of Bengaluru (https://peopleofbengaluru.com/) as the interaction and visual reference. Keep Pune branding, code and licensed assets original.
