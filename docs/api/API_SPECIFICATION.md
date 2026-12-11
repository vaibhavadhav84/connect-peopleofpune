# HTTP API specification

This v1 design is the review baseline for OpenAPI 3.1.2. Encode each approved operation under `packages/contracts` before its handler is implemented. Validate real requests and responses against those schemas. Breaking field, permission or ordering changes require a new version. [OpenAPI 3.1.2](https://spec.openapis.org/oas/v3.1.2.html)

## Conventions

Application routes use `/api/v1`, UTF-8 JSON, camelCase, UUID strings and RFC 3339 UTC timestamps. Clients send a Supabase access token via `Authorization: Bearer <access-token>`. OTP and refresh use the Supabase SDK. The server derives the actor from the token. Deny unknown mutation fields. Limit a JSON body to 16 KiB and return private responses with `Cache-Control: no-store`.

Collection responses are `{items, nextCursor}` with an opaque cursor or null, default limit 20 and maximum 50. Bind cursors to the actor, filter, sort and collection. A malformed cursor yields 400. Refresh from page one after a directory or relationship change. For messages, use sequence bounds as specified below. Serialize database bigint sequences as unsigned decimal strings.

| Resource type | Wire shape |
| --- | --- |
| Card | `{id, displayName, headline, avatarId}`. Name is 1–60 code points, headline 0–120. Trim names and require a nonblank result. Avatar ID must occur in the current or supported legacy catalogue. |
| MyProfile | Card plus `listed: boolean` and `revision: integer ≥1`. Directory listing defaults false. |
| Relationship | `{peerId, state, version, requesterId, conversationId}`. State is `none/pending/connected`, requester is nullable and present as a UUID only while pending. Conversation is non-null only for connected. An unseen pair has version 0. |
| Message | `{id, conversationId, senderId, clientMessageId, seq, text, createdAt}`. Text is trimmed plain text, 1–2000 code points. |
| Report receipt | `{id, createdAt}`. No moderator notes or target status are disclosed to the reporter. |
| Staff case | `{id, reporterId, targetId, messageId, category, details, evidence, status, createdAt, review}`. Evidence is a frozen card or the reported message excerpt. Review is null until closure, then `{moderatorId, decision, reason, decidedAt}`. |

## Operations

Paths in the table are relative to the application prefix. Anonymous operational probes use separate paths. All application routes require an active onboarded member except the three bootstrap reads/writes marked below. Staff routes also require moderator authority and MFA.

| Method and path | Input | Success and policy |
| --- | --- | --- |
| GET `/me` | Verified subject, bootstrap allowed | 200 `{onboarding:"pending", profile:null}` or `{onboarding:"complete", profile:MyProfile}`. |
| GET `/avatars` | Verified subject, bootstrap allowed | 200 `{revision, items:[{id,label,previewUrl}]}`. Return a bounded, release-managed catalogue. |
| PUT `/me/onboarding` | Bootstrap allowed. `{displayName,avatarId,headline?,listed?}` | 201 MyProfile on creation, 200 existing profile on repeat. Repeat never resets later edits. |
| PATCH `/me/profile` | `{expectedRevision, displayName?, headline?, avatarId?, listed?}`, at least one change | 200 MyProfile with incremented revision, 409 stale. Unlisting takes effect on subsequent directory reads. |
| GET `/worlds/hinjewadi` | None | 200 `{id,sceneRevision,manifestUrl,capacity}`. Manifest and assets have immutable digest-based URLs. Live capacity is decided at join. |
| GET `/people` | Optional `q` up to 60 code points, cursor, limit | 200 page of Cards. Case-folded prefix match on name or headline. Order by folded name then ID. Exclude self, unlisted, suspended and blocked peers. |
| GET `/people/{peerId}` | Peer ID | 200 `{profile:Card,relationship:Relationship}` for a visible peer. Unlisted members can still be reached through a known ID or live avatar. |
| GET `/relationships` | Optional `state=pending\|connected`, cursor, limit | 200 page of own pending/connected Relationships sorted by peerId. Filter unavailable peers. |
| POST `/relationships/{peerId}/actions` | `{action,expectedVersion}` | 200 updated Relationship. Accept `request/accept/decline/cancel/disconnect`. On stale version refetch before choosing a new action. |
| GET `/conversations` | Cursor, limit | 200 page of `{id,peerId,lastSeq,openedAt}` for open eligible threads, ordered by openedAt then ID descending. |
| GET `/conversations/{id}/messages` | Optional `afterSeq` or `beforeSeq`, limit | 200 `{items:Message[],hasMore}` sorted ascending. With afterSeq take earliest newer rows. With beforeSeq take latest older rows. With neither return the latest page. Bounds are exclusive, mutually exclusive and nonnegative. Continue from the returned edge sequence. |
| POST `/conversations/{id}/messages` | `{clientMessageId,text}` | 201 Message after commit. An identical authorised retry returns 200 with the same row. A reused key with changed text returns 409. |
| GET `/me/blocks` | Cursor, limit | 200 page of `{peerId,createdAt}` for blocks made by the caller. Order by createdAt then peerId descending. |
| PUT / DELETE `/me/blocks/{peerId}` | Empty body | 204 repeated set/remove of own directional block. Set closes pending contact and the active thread. Remove grants no connection. |
| POST `/reports` | `{clientReportId,targetId,messageId?,category,details?}` | 201 receipt, 200 identical replay, 409 changed payload for the same key. Category is `harassment/spam/impersonation/other`, details ≤1000. Target another known member. If citing a message, caller must be its recipient and target its sender. Works after block or thread closure while evidence exists. |
| GET `/moderation/reports` | `status=open\|closed` defaults open, cursor, limit | 200 page of `{id,category,status,createdAt}`, oldest first then ID. |
| GET `/moderation/reports/{id}` | Staff | 200 Staff case with only that case's evidence. |
| POST `/moderation/reports/{id}/resolution` | `{decision,reason}`, decision `dismiss/suspend`, reason 1–500 | 200 closed Staff case. Only open reports. Commit decision and account restriction atomically. 409 if already resolved, including a replay. Refetch for outcome. |

Operational `GET /health/live` reports process liveness with 200 and a minimal status. Internal `GET /health/ready` returns 200 or 503 based on required dependencies and drain state, without credentials, topology or stack traces. Phase 01 introduces liveness and foundation readiness only.

The [machine-readable contract](../../packages/contracts/openapi.json) covers the health probes, identity and profile operations, member directory, connection actions, conversation lists and private message history and sends. Phase 06 adds the block list and mutations, member report submission, the moderator queue, scoped case evidence and one-time case resolution. Moderator routes require the application moderator role and a verified Supabase aal2 token. Its response can be checked without provisioning an identity or database. Readiness uses `{"status":"ready"}` on success and `{"status":"unavailable"}` on 503. The liveness excerpt below illustrates the shape. Once an endpoint has shipped, keep additive response fields compatible with v1 consumers.

```json
{
  "openapi": "3.1.2",
  "info": {"title": "People of Pune API", "version": "1.0.0"},
  "paths": {
    "/health/live": {
      "get": {
        "operationId": "getLiveness",
        "security": [],
        "responses": {
          "200": {
            "description": "The process can serve requests.",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "required": ["status"],
                  "properties": {"status": {"type": "string", "const": "ok"}}
                },
                "example": {"status": "ok"}
              }
            }
          }
        }
      }
    }
  }
}
```

## Transition and error semantics

From `none` either peer may request. From `pending`, only its requester may cancel and only the recipient may decline or accept. From `connected` either peer may disconnect. Decline, cancel and disconnect return the pair to `none`. Simultaneous reverse requests leave one pending request. The loser refetches. A database revision check protects against an old accept applying to a new request.

Errors use `{error:{code,message,requestId,fields?}}`. Field errors, if supplied, map field names to short validation messages. 400 `INVALID_INPUT` includes self-directed relationship actions. 401 `UNAUTHENTICATED` includes invalid or expired tokens. 403 `FORBIDDEN` covers incomplete onboarding, suspension, insufficient staff authority or a visible pair action by the wrong actor. 404 `NOT_AVAILABLE` covers absent, concealed and inaccessible peer resources. 409 `STALE_VERSION`, `INVALID_TRANSITION`, `KEY_REUSED` or `CASE_CLOSED` requires state reconciliation. 413 `TOO_LARGE` rejects oversized payloads. 429 `RATE_LIMITED` includes Retry-After seconds. 503 `UNAVAILABLE` is retryable with backoff. Reuse the same send or report key after a network timeout.

Pilot quotas per subject are 120 reads/min, 30 message sends/min, 10 connection actions/min and 5 reports/hour. Enforce independent IP limits on unauthenticated ingress and OTP provider requests. Block and unblock have a dedicated quota so exhausting message quota cannot prevent self-protection. Tune against abuse reports and observed legitimate demand.

## Example exchange

An accepted member posts to their open thread. Request body and 201 response follow in order.

```json
{"clientMessageId":"ed53697b-850c-41f6-a836-5025322e84ed","text":"Meet at the tea stall?"}
```

```json
{
  "id":"b8dd8031-1475-44bf-8c5d-028533793a97",
  "conversationId":"ac7bf91f-d508-41bf-b503-268e10e667bb",
  "senderId":"56d91550-64d1-4d35-95b5-36ca5a0265a1",
  "clientMessageId":"ed53697b-850c-41f6-a836-5025322e84ed",
  "seq":"17",
  "text":"Meet at the tea stall?",
  "createdAt":"2026-12-07T09:00:00Z"
}
```

The peer receives an `inbox.changed` hint and reads with `afterSeq=16`. If a block committed first, the send returns 404 and stores nothing. See [realtime contracts](WEBSOCKET_CONTRACTS.md) and [database transactions](../database/DATABASE_SCHEMA.md).
