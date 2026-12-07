# Functional requirements

Each requirement is a planned behaviour. Acceptance uses different member identities and a separate staff identity. The [test plan](../TESTING_STRATEGY.md) maps these IDs to evidence.

| ID | Member or staff behaviour | Acceptance scenario |
| --- | --- | --- |
| FR-01 | Sign in, refresh and sign out using verified email OTP. | An unverified visitor cannot access member data. A returning verified subject gets the same account. Logout clears local session, inbox cache and socket. Expired credentials require refresh. |
| FR-02 | Complete onboarding with a display name and preset avatar. | Concurrent first submissions produce one profile. Invalid catalogue IDs fail. An incomplete account can resume onboarding and cannot enter the world. |
| FR-03 | Edit profile, headline, avatar and directory visibility. | After a reload the saved appearance and profile match. Opting out removes the directory entry. World-entry copy explains that nearby members can still open the card. |
| FR-04 | Enter and leave Hinjewadi. | The spawn point is clear. The member can reach the gate, tea stall and transit stop. A full room offers retry and access to the people directory. |
| FR-05 | Walk, turn the camera and collide on desktop and mobile. | Keyboard and touch users complete the same route. A wall stops the avatar, a camera obstacle pulls the view forward, and losing focus stops movement. |
| FR-06 | See live members join, move and leave. | Two devices see each other at matching landmarks. A disconnected member disappears within the presence timeout. Rejoining starts a new simulation session without duplicate avatars. |
| FR-07 | Find a person in the directory or from their avatar. | Paginated name/headline results include only eligible opted-in members. Selecting a result or avatar opens the profile card. Blocked and suspended peers disappear from both surfaces. |
| FR-08 | Request, accept, decline, cancel or end a connection. | Self-requests fail. A simultaneous reverse request never auto-accepts. Only the recipient can accept or decline. A stale action cannot undo a newer decision. |
| FR-09 | Send and read private text after mutual acceptance. | Only the active pair can access its conversation. A retry of the same send returns the original message. Reconnection recovers missed messages in order. A later connection period opens a fresh thread. |
| FR-10 | Block and unblock. | Either direction of block ends pending or accepted contact and hides the peer from search, profiles, live snapshots and messages. A member can remove only their own block. Unblocking alone never reopens a thread. |
| FR-11 | Report a person or a received message. | A receipt survives a retry. Staff can identify the relevant person and quoted evidence. A member can submit a known incident after blocking. Another person's thread is inaccessible. |
| FR-12 | Review reports and act as a moderator. | Staff can list open cases, inspect scoped evidence and dismiss or suspend with a reason. Closure and audit commit together. A second reviewer cannot overwrite the first decision. Suspension revokes live access. |
| FR-13 | Use the social features without a functioning canvas. | With WebGL unavailable, a keyboard or touch user can complete onboarding, edit their preset, browse, connect, message, block and report using HTML controls. |

The server supplies actor identity, relationship state and simulation position. Unknown IDs and resources concealed by privacy policy use the same unavailable response. The [HTTP](../api/API_SPECIFICATION.md) and [realtime](../api/WEBSOCKET_CONTRACTS.md) contracts define recovery, limits and exceptions for self-service safety actions.
