# Deployment strategy

The pilot topology places web, API and PostgreSQL near the Pune audience, with TLS ingress and a static asset origin. Select an available India region after measuring latency and confirming cost, provider terms and backup capability. Hosting and production credentials are open decisions.

| Environment | Shape and isolation | Purpose |
| --- | --- | --- |
| Local | pnpm workspace processes or Docker Compose, local PostgreSQL, test auth issuer or dedicated local Supabase environment when identity lands. | Repeatable development, migrations and socket smoke. |
| CI | Ephemeral runner, synthetic identities, disposable PostgreSQL service, isolated image build. | Verify the lockfile, contracts, build and tests without production secrets. |
| Staging | Same Node and database major, a long-lived API container, separate Supabase project, database, secrets and CDN prefix. | Prove proxy upgrades, real OTP, compatibility, restore and production-image behaviour. |
| Production | Versioned Next.js and single NestJS containers, restricted managed PostgreSQL with point-in-time recovery, separate auth project and immutable scene assets. | Pilot with one authoritative room and one deployment region. |

## Build and promotion

1. GitHub Actions checks out the reviewed revision using minimally scoped permissions. Pin actions to commits, Node/pnpm to the reviewed patches, base images to digests and builds to the frozen pnpm lockfile. Cache dependency/build inputs without secrets or authenticated responses.
2. Build multi-stage, non-root Linux images. Include production dependencies, generated Prisma client and matching Rapier/collider assets when the corresponding features exist. Validate environment at process start. Expose public configuration separately from private database URLs and deployment credentials.
3. Generate immutable application and asset digests. Push release images to the chosen registry only through the authorised release workflow. Publish the new asset revision alongside previous revisions. Promote the identical tested artifacts between environments with environment-specific configuration.
4. Run `prisma migrate deploy` once per release through a serialised job using the migration role and direct database connection. Runtime uses a bounded pool. Apply additive schema changes first, deploy compatible readers/writers, backfill separately and defer destructive cleanup to a later release with a backup.
5. Stage a real Socket.IO handshake through the production-like ingress. Route `/api/v1` and `/socket.io` to Nest and other application paths to Next. Enable protocol upgrade, disable proxy buffering on socket traffic and allow idle time beyond the heartbeat window. Keep one live room owner even during deployments.
6. Promote after the release gate. Drain the old API, reject joins, signal clients, finish in-flight transactions, terminate the old room owner and activate its successor. Clients re-authenticate and rejoin at spawn. Accept a brief readiness gap for the pilot. Smoke-test auth, socket join, message acknowledgement, block and directory.

For staging or production, supply DB runtime and migration credentials separately, trusted issuer/JWKS URL, audience, allowed origins, public Supabase URL/publishable key, asset origin/revision and log level. Keep migration credentials out of the serving containers. Serve private responses without shared caching. Content-addressed GLBs and textures can use long-lived immutable caching.

## Observability, rollback and recovery

Pino emits structured request IDs and redacted errors. Track readiness, directory availability, HTTP error rates and latency, DB pool wait, room occupancy, tick lag, dropped snapshots, reconnects and report queue age. Alert on five consecutive failed minute probes, sustained budget misses or growing review backlog. Route alerts to named pilot owners before public launch.

On a bad release, stop promotion, drain the failing owner, restore prior application and scene digests and run the smoke suite. Keep database changes backward-compatible through the rollback window. For an incompatible data change, stop affected writes, choose a reviewed forward fix or restore into an isolated database, validate it and switch traffic after assessing potential data loss. Never run a destructive down migration as an automatic rollback.

Require encrypted backups and WAL-based recovery for the proposed 15-minute RPO. For the two-hour RTO drill, restore a timestamped backup and logs into isolation, verify schema, account restrictions, message order, reports and grants, reapply pending erasures and measure time to service. Record actual recovery point, duration and release digests. Exercise the drill before beta and after backup policy changes. Supabase identity recovery has a separate provider dependency and must also be tested before launch.
