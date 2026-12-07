# Security architecture

The browser, including its scene, identifiers, timestamps and local roles, is outside the server trust boundary. Supabase Auth establishes identity. NestJS decides which application object, room or moderator action that identity may access.

## Identity and session lifecycle

Use Supabase verified email OTP via the browser SDK. Configure asymmetric signing keys. The HTTP bearer header and Socket.IO handshake auth field carry the access token over TLS. Verify the signature with the configured project's JWKS, a fixed allowed algorithm, expected issuer and audience, expiry, applicable not-before time and a valid UUID subject. Bound key caching and refresh on an unknown key ID. Reject unverifiable tokens. Trust only the configured issuer URL when fetching keys. [Supabase JWT verification](https://supabase.com/docs/guides/auth/jwts)

Keep the browser SDK session in tab-scoped session storage for the pilot. XSS can read it. Use text rendering, a restrictive CSP with reviewed WASM allowance limited to the world, pinned scripts and tight origin allowlists. Recheck session management before beta. Keep tokens out of query strings, SSR markup, logs, analytics and service-worker caches. Clear session state and member-specific caches on sign-out. Provider logout revokes refresh access. Configure a short access-token lifetime and enforce expiry on open sockets. A local suspension blocks new API operations and disconnects all devices immediately.

Create the application identity idempotently from the verified subject at onboarding. Store role and suspension in application-owned PostgreSQL. Changing user-editable auth metadata cannot promote a moderator. Provision staff roles through audited administrator operations with least privilege. Require staff MFA before beta and verify the corresponding assurance claim for moderation endpoints.

## Object access rules

| Actor and surface | Enforcement |
| --- | --- |
| Anonymous or pending onboarding | Public liveness only for anonymous requests. Verified pending subjects can read their bootstrap state and the avatar catalogue and complete onboarding. |
| Active member searching or viewing a profile | Directory requires opted-in, active profiles. Direct cards are visible to other active members unless either has blocked the other. Only a profile's owner can edit it. |
| Connected pair | Lock the canonical pair for mutations. Only an active unblocked participant can read or write its open conversation. Authenticate afresh for HTTP history even after a socket hint. |
| Blocked pair | Suppress both directions in discovery, direct profiles, relationships, inbox, snapshots and new contact. A member retains their own block-management list and may report a known incident. Generic unavailable errors protect concealed resources. |
| Reporter | Permit a report on a known target, including a blocked peer. Verify the reporter participated in the referenced thread and received the message from the target, even if the thread has since closed. Apply submission quotas. |
| Moderator | Role, active status and staff assurance are required. Limit evidence to the reported person or message. Record case, decision, reason, actor and timestamp in an append-only audit. Prevent self-review and review of a case filed by the reviewer. |

## Boundary controls and operations

- Validate strict request and event shapes, Unicode code-point length, enum/ID allowlists, finite numbers, byte caps and body size before business logic. Use bound Prisma queries and parameterised SQL for constraints or locks. Apply quotas by member and by origin IP at ingress where appropriate. Enforce the same policy when refreshing, reconnecting or retrying.
- Use a same-origin production ingress, explicit allowed browser origins and Socket.IO handshake origin checks. HTTP mutations use bearer auth. Accept member credentials only over HTTPS/WSS in hosted environments.
- Keep application tables in a schema excluded from the Supabase Data API. Revoke anonymous/authenticated database grants. Use a restricted application role and a separate migration role. Database TLS, encrypted volumes and encrypted backups are release requirements.
- Inject secrets from the target secret store. The browser receives only public origin, Supabase project URL and publishable key. CI uses scoped, short-lived deployment identity. Rotate database access, signing keys and deployment credentials using overlapping validity and a smoke test.
- Pino records request ID, route/event type, status, duration and coarse counters. Redact credentials, email, message bodies, report evidence, query text and exact positions. Keep audit access narrower than application-log access.
- Restrict asset origins to the release manifest. Accept preset IDs only. Use DB backups and restricted staff access for recovery. A release owner must approve retention, erasure and moderation coverage before beta. See the [data lifecycle](../database/DATABASE_SCHEMA.md#retention-and-erasure).

Acceptance includes a revoked member with an already-open socket, a cross-pair message read, concurrent send/block, an unauthorised staff request, identity changes in one browser and log redaction. See the [test matrix](../TESTING_STRATEGY.md).
