# Phase 07 pilot decision · 13 December 2026

**Hold public invitations.** The native release candidate passed local build and recovery checks. The release owner still needs a qualified staging deployment, reference-device results and operational sign-off. The tested application revision is `496cbc9`. The recovery and container test harnesses also use the shared serving-role grant check introduced during this qualification.

[Machine-readable measurements and build hashes](phase-07-local-2026-12-13.json)

| Local check | Result |
| --- | --- |
| Mixed commands through the web proxy | 10,000 profiles, 24 occupants, 1,200 commands in 59.962 s. Directory p95 **8 ms**, message send p95 **12 ms**, send through matching recipient history read p95 **19 ms**. |
| Forced API exit and point-in-time recovery | Source incident occurred 202 ms after the selected restore point. Restored service checks and an identical committed-send retry completed in **1.231 s**. All eight fixture tables matched after replaying the pending erasure. |
| Chromium route | Keyboard and emulated touch each reached spawn in about 2.27 s. Both recorded a 16.8 ms p95 frame interval. These were single cold samples on an M1 Pro, outside the required physical-device full-room protocol. |
| Build and checks | Two frozen native builds and smokes passed. Strict typecheck, eight contract tests and the world suite passed. Lint exited successfully with 28 warnings. |

| Gate | Evidence and next decision |
| --- | --- |
| Rendering and recognition · NFR-01 | QA needs five cold entries per physical baseline device and a three-minute full-room route. Record p75 entry time, p95 frame interval and downloaded bytes. Product needs resident recognition of the three landmarks. |
| Multiplayer · NFR-02 | The [December 10 impaired-network soak](phase-04-soak-verified-2026-12-10.json) recorded 188 ms p95 and zero movement writes. Operations should repeat the soak on the release topology with the current safety filters. |
| Directory and messaging · NFR-03 | The local full-room run measures 600 directory commands and 600 message commands through the web proxy. Staging must verify regional ingress latency and visible delivery in a rendering client. |
| Recovery · NFR-04 | PostgreSQL 18.4 restored the fixture on loopback. A message committed before source API termination retained its identity through replay and retry. Operations must repeat against the managed pilot database, encrypted backups and its actual archive cadence. |
| Accessibility and compatibility · NFR-05, NFR-08 | Chromium automation covers HTML social controls, keyboard movement, emulated touch and WebGL loss. QA must verify screen-reader use, contrast, target sizes, both mobile orientations, physical reference devices and current/previous browser versions. |
| Privacy · NFR-06 | Local identity and access tests cover private history, symmetric blocks, staff assurance and scoped evidence. Product and safety owners must approve retention, erasure and moderator coverage. Asset authorship and map licence are recorded in the [scene ledger](../../assets/hinjewadi/README.md) and [avatar ledger](../../assets/avatars/README.md). |
| Operations · NFR-07 | Staging still needs hosted OTP and MFA, regional authenticated probes, a demonstrated alert within five minutes, API drain and rollback, named on-call and moderation owners, and a decision on the 30-day availability target. |
| Release artifacts · NFR-08 | Two independently unpacked source copies passed offline frozen installation, production build and native smoke. Their lockfile, compiled contracts, OpenAPI and seven public assets matched by SHA-256. The December 11 Docker build was interrupted for disk pressure. On December 13 the local Docker executable points to a missing Docker Desktop installation. Linux production-image verification remains open. |

Record staging URL and region, immutable image digests, physical device and browser versions, probe and rollback outcomes, and named approvers before changing the decision. The [qualification commands](../TESTING_STRATEGY.md#pilot-qualification) describe how to repeat the local evidence.

## Staging handoff

The [recommended deployment](../DEPLOYMENT_STRATEGY.md#recommended-staging-target) uses AWS Mumbai and a dedicated Supabase staging project. The public origin, budget and deployment account have not been supplied. The unauthenticated ingress check is available as `pnpm test:staging`. Hosted results remain pending.
