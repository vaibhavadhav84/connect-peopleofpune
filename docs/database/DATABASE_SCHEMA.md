# Database schema

This is the logical PostgreSQL 17 model for a private application schema. Prisma migrations will own the physical tables. Use UUID primary keys unless stated otherwise, UTC `timestamptz` for instants and foreign keys for all local references. Supabase `sub` is an external identity reference. The application database can run separately from the auth provider.

```mermaid
erDiagram
    MEMBER ||--o| PROFILE : completes
    MEMBER ||--o{ PAIR : lower_member
    MEMBER ||--o{ PAIR : higher_member
    MEMBER ||--o{ BLOCK : initiates
    MEMBER ||--o{ BLOCK : receives
    PAIR ||--o{ CONVERSATION : opens
    CONVERSATION ||--o{ MESSAGE : contains
    MEMBER ||--o{ MESSAGE : sends
    MEMBER ||--o{ REPORT : files
    MEMBER ||--o{ REPORT : reported_person
    MESSAGE o|--o{ REPORT : cited_evidence
    REPORT ||--o| REVIEW : resolved_by
    MEMBER ||--o{ REVIEW : moderates
    MEMBER {
        uuid id PK
        string role
        string status
    }
    PROFILE {
        uuid member_id PK, FK
        string display_name
        string avatar_id
        boolean listed
        int revision
    }
    PAIR {
        uuid id PK
        uuid low_id FK
        uuid high_id FK
        uuid requester_id FK
        string state
        int version
    }
    BLOCK {
        uuid blocker_id PK, FK
        uuid blocked_id PK, FK
    }
    CONVERSATION {
        uuid id PK
        uuid pair_id FK
        bigint last_seq
        datetime closed_at
    }
    MESSAGE {
        uuid id PK
        uuid conversation_id FK
        uuid sender_id FK
        uuid client_message_id
        bigint seq
    }
    REPORT {
        uuid id PK
        uuid reporter_id FK
        uuid target_id FK
        uuid message_id FK
        uuid client_report_id
    }
    REVIEW {
        uuid report_id PK, FK
        uuid moderator_id FK
        string decision
    }
```

## Records and indexes

| Record | Additional fields and invariants | Lookup or index |
| --- | --- | --- |
| Member | ID equals verified subject. Role `member/moderator`, status `active/suspended`, created/updated times. Default member, active. | Subject PK. |
| Profile | One per member. Name 1–60, headline 0–120 code points, catalogue avatar ID, listed defaults false. Positive revision. | Partial directory index on `(lower(display_name), member_id) WHERE listed`. Prefix search on folded names or headlines, with suitable pattern indexes after checking EXPLAIN. |
| Pair | Unique sorted `(low_id, high_id)`, low < high. State `none/pending/connected`. Requester is one endpoint only while pending, otherwise null. Version starts at 0 and increases on transitions. | Unique canonical key and indexes for each endpoint with state. Keep a cleared row so old versions cannot recur. |
| Block | Composite primary key on directed endpoints, different members, created time. | Reverse index on `(blocked_id, blocker_id)` for either-direction checks. |
| Conversation | Two participants inherited from the pair. Opened/closed times. Last sequence starts at 0. Each new acceptance opens a new UUID. | Unique partial index on pair where closed_at is null. |
| Message | Sender is an endpoint. Plain text 1–2000 code points after trimming. Created time. Positive sequence. Messages immutable in the MVP. | Unique `(conversation_id, seq)` for ordered reads and `(conversation_id, sender_id, client_message_id)` for retries. |
| Report | Reporter differs from target. Optional message, category, plain details ≤1000, created time and `open/closed` status. Preserve a limited evidence snapshot and a fingerprint of normalised submission fields for replay checks after a referenced message expires. | Unique `(reporter_id, client_report_id)`. Queue index `(status, created_at, id)`. |
| Review | One immutable decision per case. Moderator, decision `dismiss/suspend`, required reason 1–500 and decision time. | Unique report PK prevents double closure. Staff reads by case and time. |

Implement checks and partial unique indexes with reviewed SQL migrations where Prisma cannot express them. Timestamps and sequences are assigned on the server. Keep the avatar catalogue and scene revisions in versioned assets. The database has no movement, heartbeat or presence tables.

## Transactions and contention

1. **Onboarding.** Upsert by verified subject and insert the profile in one transaction. Repeated onboarding returns the existing profile. Profile edits use a revision precondition.
2. **Relationship changes.** Insert the canonical pair on conflict do nothing, then lock it for update before reading blocks and current state. Validate the expected version, actor and legal transition. Accept and open a conversation atomically. Decline/cancel clear pending state. Disconnect closes the thread and clears the pair. Crossed requests require an explicit later accept.
3. **Blocking.** Take the same pair lock even when there has never been a request. Insert the directed block idempotently, clear pending/connected state, close any thread and advance the version on change. Removing one's own block never changes the pair back to connected. Fan-out observes restrictive policy before acknowledging.
4. **Messaging.** Lock the pair, verify both members active and thread open, then check the retry key. Return the original row for identical text, conflict for different text. Increment the conversation counter and insert the message in the same transaction. Commit order per thread follows sequence order, including during retries.
5. **Safety.** Check message provenance and store the report atomically. Repeating the same key and payload returns the receipt. Lock an open report for review, verify staff authority, append the decision, close the report and apply any suspension in one transaction. Serialize status checks against suspension with member locks, acquiring affected member rows in UUID order before pair, conversation or case locks across all write paths. Retry bounded transient transaction conflicts with the same operation identity.

## Retention and erasure

Under the proposed pilot policy, room state expires on exit, logs expire after 14 days, closed thread content after 30 days, closed reports and scoped evidence after 90 days, and encrypted backups after 30 days. Open threads and open cases retain the content needed for their function. A cleanup job deletes in bounded batches and preserves a report snapshot across message expiry by nulling its optional message FK. Restrict safety evidence to authorised staff.

On a verified erasure request, suspend the subject, disconnect devices, revoke provider sessions, remove discovery/profile data, close threads and purge or de-identify affected records under the approved policy. Use a restricted tombstone while required evidence references exist. Coordinate provider identity removal as a retryable operation across the two systems. Reapply erasures after restoring a backup before reopening access. Log counts and case references only. Product and operations own approval of exact retention exceptions and restore handling.
