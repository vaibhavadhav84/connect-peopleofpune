# Product requirements

## Audience and first journey

People of Pune serves professionals, independent makers, students entering the workforce and community organisers who want a low-pressure introduction. A member chooses a display name and avatar, enters Hinjewadi, finds someone by their headline, asks to connect and sends a private message after acceptance. A moderator can act on a reported encounter using the evidence attached to that report.

The neighbourhood is a stylised interpretation. A campus gate, tea stall and transit stop give members three recognisable meeting points. The art team will review the blockout with Pune residents before finalising it. Joining exposes the avatar and profile card to other eligible occupants. Display names may be pseudonyms. Physical address, employer verification and live device location are unnecessary.

## MVP boundary

| Capability | Product decision for the first release |
| --- | --- |
| Explore | One walkable Hinjewadi room with third-person camera, static collisions, keyboard/pointer and touch controls. An HTML directory, profile view and inbox remain usable outside 3D. |
| Join | Verified email sign-in via Supabase Auth. Complete onboarding once and choose from a licensed preset avatar catalogue. |
| Meet | See live occupants, inspect a card or browse an opt-in directory by name or headline. Leaving the world removes live presence. |
| Connect | One pending request per pair. Recipient may accept or decline. Either connected member can disconnect. |
| Converse | One private, plain-text thread per accepted connection period, with live updates and durable history for that period. |
| Stay safe | A directional block hides both members from one another. A member can report a person or a received message. Staff can dismiss a report or suspend a member and audit the outcome. |

Additional districts, public feeds or chat, groups, voice/video, custom uploads, payments, NPC populations and multi-region worlds are outside this release. Launch language is English, with Unicode member text.

## Outcomes and release evidence

| Outcome | Proposed pilot acceptance |
| --- | --- |
| Members can meet through place | At least four of five first-time pilot participants find a named meeting point and open a peer card unaided within three minutes after onboarding. Test across both input modes. |
| Introductions work end to end | Two independent accounts exchange a request and a message. The recipient sees it once following a disconnect and reconnect. |
| Members control contact | A declined invitation grants no inbox access. A block removes each participant from the other's view and disallows contact across every supported surface. |
| The service is operable | A moderator resolves a seeded report, a restore drill recovers its audit record, and the measured device and load gates pass. |

These are proposed pilot targets. Product owns consent wording and pilot feedback. Engineering owns reproducible measurement. Moderation owns response coverage. Use aggregate counts of completed onboarding, first accepted connections and first messages. Omit content, coordinates and search terms from analytics.

## Assumptions requiring review

Start with one India-region deployment and a room capacity of 24. A full room leaves directory and inbox access available. Review public launch audience, privacy/retention policy, moderation staffing, named pilot hardware and hosting budget with the project owner before beta. The [tracker](../IMPLEMENTATION_TRACKER.md) assigns decision points. Detailed acceptance is in the [functional requirements](FUNCTIONAL_REQUIREMENTS.md) and [quality targets](NON_FUNCTIONAL_REQUIREMENTS.md).
