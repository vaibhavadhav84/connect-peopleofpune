# WebSocket contracts

Use Socket.IO v4 over TLS, Engine.IO path `/socket.io`, namespace `/v1`. A plain WebSocket client cannot speak this contract directly. Send handshake auth `{protocolVersion:1,accessToken:string}`. The application rejects unsupported versions with `connect_error.data.code = VERSION_UNSUPPORTED`. Missing, invalid or expired tokens yield `UNAUTHENTICATED`, and ineligible accounts yield `FORBIDDEN`. Use refresh and a new handshake at token expiry.

All payloads are strict UTF-8 JSON. A session ID is an opaque UUID for one room join. A sequence or tick is a nonnegative safe integer within that session or room lifetime. Coordinates are finite metres in X/Y/Z order. Yaw uses radians in [-π, π]. Input and leave commands can only reference a session owned by the current socket. The authenticated member's private notification channel is server-assigned.

## Event catalogue

| Direction and event | Data | Delivery and effect |
| --- | --- | --- |
| Client → server `world.join` | `{worldId:"hinjewadi",sceneRevision:string}` | Ack `{ok:true,sessionId,snapshot}` or error. Join is idempotent on the same live socket. An accepted second controller replaces the old session. |
| Client → server `world.input` | `{sessionId,seq,moveX,moveZ,yaw}` | Volatile, ≤20/s. Start seq at 1, require increasing values and vector magnitude ≤1 with a small rounding tolerance. Components in [-1,1]. Send zero vector to stop. Snapshots carry last processed seq. |
| Client → server `world.leave` | `{sessionId}` | Ack `{ok:true}` for owned current or just-left session. Release room slot. Other sessions receive `SESSION_INVALID`. |
| Server → client `world.snapshot` | Snapshot shape below | Volatile full visible set at up to 20 Hz, including self. Apply only to current session and increasing tick. Remove absent peers on application. |
| Server → client `world.ended` | `{sessionId,reason:"replaced"\|"draining"}` | Stop controls and clear room state. A lost transport also clears the scene roster. |
| Server → client `inbox.changed` | `{}` | Post-commit hint for an eligible member's devices after a message or conversation change. Refetch open threads and current history. |
| Server → client `social.changed` | `{}` | Profile, relationship or access invalidation. Discard stale peer views and reconcile eligible cards, relationships and conversations. |
| Server → client `session.ended` | `{reason:"expired"\|"forbidden"\|"draining"}` | Best effort before disconnect. Clear private state on lost authorisation. Only retry with an eligible session. |

Command failures on join/leave use `{ok:false,error:{code,retryAfterMs?}}`. Codes are `INVALID_INPUT`, `ROOM_FULL`, `SCENE_MISMATCH`, `SESSION_INVALID`, `FORBIDDEN`, `RATE_LIMITED` and `UNAVAILABLE`. Re-fetch the scene descriptor on mismatch. Stay in the directory and offer retry on capacity. Use three-second command ack timeout. A join can be retried on the same socket, and a reconnect creates a new simulation session.

Drop old, malformed or non-finite inputs, frames above quota and input with wrong session ID. Never buffer inputs for transport reconnect. Close sockets after sustained invalid traffic. Cap incoming event payloads at 4 KiB, handshake attempts at 20/min per IP and join attempts at 6/min per member. Full snapshots are outbound and may exceed the inbound limit.

## Snapshot

A snapshot is addressed to one receiver. `lastProcessedSeq` acknowledges only that receiver's applied input, starting at 0. `players` contains only visible active room members. Each item has a subject ID, catalogue avatar ID, world position and yaw. Use the HTTP profile card for personal text. An initial snapshot may have tick zero.

```json
{
  "sessionId":"5c8bf86d-1e54-40f8-89fd-51fe4fcb9d87",
  "tick":42,
  "lastProcessedSeq":9,
  "players":[{
    "id":"56d91550-64d1-4d35-95b5-36ca5a0265a1",
    "avatarId":"banyan",
    "position":[3.4,0.9,-2.5],
    "yaw":1.57
  }]
}
```

## Recovery contract

Assume every server hint can be lost or repeated. An instrumented client that last read sequence 16 must recover 17 and 18 through paged HTTP even if it received zero hints. Mark only contiguous rows as seen. Dedupe by message ID and detect sequence gaps. Refresh on reconnect, foreground focus and every 15 s while a relevant screen is active. Clear a closed or inaccessible thread on 404. There is no socket send command for durable messages.

Disconnect synchronously releases socket ownership when detected. A 10 s heartbeat and 15 s timeout bound silent failures. Rejoin authenticates, loads current privacy filters and returns a full snapshot from spawn. A former controller's queued input cannot move the replacement. The [room design](../architecture/REALTIME_ARCHITECTURE.md) and [HTTP specification](API_SPECIFICATION.md) define authority and durable recovery.
