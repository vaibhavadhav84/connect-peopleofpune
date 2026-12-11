# Realtime architecture

The NestJS Socket.IO gateway serves one pilot room named `hinjewadi`. It also delivers private invalidation hints to an authenticated member's devices, including devices using only the directory. Joining a room requires an explicit command. The gateway assigns membership, actor identity, spawn and a fresh simulation session ID.

```mermaid
sequenceDiagram
    participant A as Member A
    participant G as Nest gateway
    participant R as In-memory room
    participant B as Member B
    A->>G: Connect with access token and protocol version
    A->>G: world.join with scene revision
    G->>R: Verify capacity and initialise policy and capsule
    G-->>A: Acknowledge session and filtered initial snapshot
    A->>G: world.input with session and sequence
    G->>R: Replace latest valid intent
    R->>R: Fixed physics step
    R-->>G: Current poses and processed sequences
    G-->>B: Filtered world.snapshot
    G-->>A: Authoritative snapshot for reconciliation
```

## Admission and simulation

- Authenticate the Socket.IO handshake, validate the subject's active status and completed profile, then create the server-owned per-user channel. Check token expiry on a timer and before admission. Refresh opens a new authenticated transport.
- Allow one controlling world socket per member. A fresh join replaces that member's previous controller and invalidates its session. Repeating a join on the same live socket returns its current session. Check replacement before capacity so a full room still admits a controller handover.
- Accept up to 24 members. At 20 Hz, validate bounded wish vectors, finite angles, increasing sequences and the current session. Keep the latest input per member. Expire it after 250 ms. The server limits speed and constrains the capsule against the shared scene. Use elapsed server ticks for displacement.
- Simulate at 20 Hz, send full per-recipient snapshots at up to 20 Hz, and drop stale frames on backpressure. Bounded catch-up and a tick-lag alarm prevent a stalled event loop from producing a burst of movement. At this capacity a full filtered list simplifies recovery. Profile text and message content travel over HTTP.
- Use a heartbeat interval of 10 s and timeout of 15 s. Purge a lost presence within the 30 s budget. Leave and suspension remove the controller immediately. Retire sequence numbers and buffers with each session.

## Delivery and visibility

The room keeps member IDs, current poses, last inputs and a symmetric visibility filter derived from directional blocks and active status. Populate the filter before the first snapshot. Use the same serialised policy updates for join, block, suspension and handover so an older database read cannot reintroduce an excluded peer. Pause affected fan-out while a restrictive policy change commits, update the filter, then resume and acknowledge. A failed policy refresh removes affected members from fan-out until reloaded. A frame already delivered can only be removed from the next rendered view.

Socket.IO preserves order on a connection and defaults to at-most-once delivery. A dropped snapshot is replaced by the next full one. Durable writes use HTTP and a database transaction. A post-commit event carries a generic invalidation signal to the authorised user's own channel. On hint, focus, reconnect and a 15 s foreground refresh, the client reconciles active relationships and inbox via HTTP. An open thread fetches messages beyond its last contiguous sequence. After access loss, clear the peer and thread caches. [Socket.IO delivery guarantees](https://socket.io/docs/v4/delivery-guarantees/)

## Failure and scale boundary

On disconnect stop sending input, discard queued movement, reconnect with jittered backoff (0.5–15 s), validate a fresh token and rejoin from spawn. An incompatible scene revision prompts a manifest reload. On graceful shutdown, the API stops admissions, signals draining, finishes in-flight durable transactions and closes sockets. Room memory disappears. Confirmed messages and relationships survive.

Deploy a single live room owner. For a future second process, first specify room assignment, durable policy invalidation, distributed admission/rate limits and inter-process fan-out. A Socket.IO adapter alone cannot assign simulation authority. Trigger that review when the 24-member soak misses tick or HTTP budgets after profiling, or when a second simultaneous room becomes a product requirement. The [event contract](../api/WEBSOCKET_CONTRACTS.md) defines wire details.

## Phase 04 implementation

The Nest-managed LiveRoom service attaches Socket.IO directly to the existing HTTP server. The browser uses WebSocket transport. A fixed 50 ms server timer advances each member's independent capsule against the same immutable street. The browser predicts movement, replays unacknowledged inputs after snapshots and smooths other walkers' poses. Movement state lives in process memory. The API checks completed active profiles at handshake and join and rechecks participating members every five seconds. Block mutations and coordinated block invalidation are dependencies of the later member-safety phase.
