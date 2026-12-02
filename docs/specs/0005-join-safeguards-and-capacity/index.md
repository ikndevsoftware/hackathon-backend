# 0005. Guard the join flow with capacity and date limits

**Date**: 2026-12-01
**Status**: In Progress

## Summary

This spec hardens the existing participant join flow so a real event fills correctly. Each hackathon gets a minimum and a maximum participant count (defaults 40 and 100), and a join is refused once the event is full. A participant can leave any time before the event starts, unless they already submitted a project. Admins can list who has joined. The capacity check is atomic, so two people hitting the last seat at the same moment cannot push the count past the maximum.

## Requirements

**User stories**:
- As a participant, I want to join an active event that still has room, so that I can take part.
- As a participant, I want to leave an event before it starts, so that I can withdraw if my plans change.
- As an admin, I want to set the minimum and maximum participants for an event, so that capacity matches the room I have.
- As an admin, I want to list who has joined, so that I can plan for the event.

**Acceptance criteria** (the contract):

- **AC-1**: A hackathon has `minParticipants` (integer, default `40`) and `maxParticipants` (integer, default `100`). Creating or updating a hackathon with an effective `minParticipants` greater than the effective `maxParticipants`, or with either value below `1`, returns `400` with a clear field message and makes no change. On update, a value left out keeps the current value.
- **AC-2**: Reading a hackathon through `GET /hackathon` and `GET /hackathon/:id` returns `minParticipants` and `maxParticipants`.
- **AC-3**: A `PARTICIPANT` joins an event that is active, not ended, and has fewer participants than `maxParticipants`; the response returns the new membership row with `id`, `hackathonId`, `userId`, and `joinedAt`.
- **AC-4**: When the participant count already equals `maxParticipants`, a join returns `409` with the message "This hackathon is full" and adds no row.
- **AC-5**: When two joins race for the last seat, at most `maxParticipants` memberships exist as a result; the count never exceeds `maxParticipants`, and the losing request returns `409`.
- **AC-6**: A join to an inactive event or an ended event still returns `400`, and a judge joining the same event still returns `400`, unchanged from today.
- **AC-7**: A participant leaves through `DELETE /hackathon/:id/join` before `startDate`; their membership row is removed and the call succeeds.
- **AC-8**: A leave after `startDate` returns `409` and the membership stays.
- **AC-9**: A leave for an unknown hackathon, or for a hackathon the caller has not joined, returns `404`.
- **AC-10**: A leave is blocked with `409` and a clear message when that participant already has a project in the event; the membership and project both stay.
- **AC-11**: After leaving, the same participant can join again while the event is active, not ended, and has room.
- **AC-12**: An `ADMIN` reads `GET /hackathon/:id/participants` and gets each participant's `id`, `name`, `email`, and `joinedAt`, ordered by `joinedAt`. A non admin gets `403`, an unauthenticated caller gets `401`, and an unknown hackathon gets `404`.
- **AC-13**: A caller without the `PARTICIPANT` role cannot join, and gets `403`.
- **AC-14**: An admin may lower `maxParticipants` below the current participant count; the edit succeeds, no participant is removed, and new joins are blocked until the count drops below the new maximum.

**Out of scope**: `GET /hackathon/mine`, and the custom validator that `endsAt` is after `startsAt`. Both wait for their own slice. Also out of scope: blocking event activation or publishing when the minimum is not met; the minimum is setup validation and display only in this spec.

## Decision

**Chosen option**: Option 1, fix in place. Add `minParticipants` and `maxParticipants` to `Hackathon`, enforce capacity in the existing join method with an atomic transaction, and add leave and participants list endpoints to the hackathon module.

The capacity check counts current participants and inserts inside one transaction, reusing the serializable and bounded retry pattern from `UserService`. The minimum is validated at setup and shown in reads, but does not block joining, because a lower bound cannot be enforced on an incoming join.

**Implementation skills**: none used for this design.

## Feature design

**Data model sketch**:
- `Hackathon` gains `minParticipants Int @default(40)` and `maxParticipants Int @default(100)`, both required. The invariant is `1 <= minParticipants <= maxParticipants`.
- `HackathonParticipant` is unchanged; its unique `(hackathonId, userId)` already prevents duplicates and supports rejoin after a delete.
- `Project` is read only here, to check whether a participant owns a project before allowing a leave.
- One additive migration adds the two columns with defaults, so existing rows get `40` and `100`.

**State transitions**:
- Membership: absent -> joined (join), joined -> absent (leave before start). There is no other membership state.
- No change to hackathon activation or results state.

**API surface**:

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `POST /hackathon/:id/join` | POST | `id` path string (req) | membership row: `id`, `hackathonId`, `userId`, `joinedAt` | session, `PARTICIPANT` | `400` inactive, ended, or judge conflict; `401` no session; `403` wrong role; `404` unknown hackathon; `409` duplicate or full |
| `DELETE /hackathon/:id/join` | DELETE | `id` path string (req) | success confirmation | session, `PARTICIPANT` | `401` no session; `403` wrong role; `404` unknown hackathon or not a member; `409` after start or project exists |
| `GET /hackathon/:id/participants` | GET | `id` path string (req) | list of `{ id, name, email, joinedAt }` ordered by `joinedAt` | session, `ADMIN` | `401` no session; `403` not admin; `404` unknown hackathon |
| `POST /hackathon` | POST | `minParticipants?`, `maxParticipants?` in body | created hackathon including the two fields | session, `ADMIN` | `400` invalid bounds |
| `PATCH /hackathon/:id` | PATCH | `minParticipants?`, `maxParticipants?` in body | updated hackathon including the two fields | session, `ADMIN` | `400` invalid bounds |
| `GET /hackathon`, `GET /hackathon/:id` | GET | none | hackathon including `minParticipants`, `maxParticipants` | session | `401` no session; `404` unknown (single) |

**Value sourcing**:

| Action | Value produced / displayed | Source |
|---|---|---|
| Join checks capacity | current participant count | count of `HackathonParticipant` where `hackathonId` equals the path id, inside the join transaction |
| Join checks capacity | maximum allowed | `Hackathon.maxParticipants` column |
| Join checks window | active flag, end date | `Hackathon.isActive` and `Hackathon.endDate` columns |
| Join writes membership | participant user id | `session.user.id` |
| Join writes membership | hackathon id | path param `:id` |
| Join writes membership | join time | `HackathonParticipant.joinedAt` default `now()` |
| Leave checks window | start date | `Hackathon.startDate` column |
| Leave checks project | whether a project exists | count of `Project` where `hackathonId` and `userId` match, inside the leave transaction |
| Leave removes membership | membership to delete | `HackathonParticipant` unique `(hackathonId, userId)` |
| Participants list | user id, name, email | `User` row joined through `HackathonParticipant.user` |
| Participants list | join time | `HackathonParticipant.joinedAt` column |
| Capacity setup | min and max values | request body, falling back to current or default values |
| Capacity setup | validation result | effective min and max after merge |

**Key invariants**:
- `1 <= minParticipants <= maxParticipants` at all times.
- The participant count for a hackathon never exceeds `maxParticipants`.
- A leave is allowed only while the current time is before `startDate`.
- A leave is blocked while the participant owns a project in that hackathon.
- A membership is unique per `(hackathonId, userId)`, which makes rejoin work after a delete.

**Security model**:
- Joining and leaving require the `PARTICIPANT` role, checked by the existing `AuthGuard` and `Roles` decorator. A leave only ever removes the caller's own membership, taken from `session.user.id`, never an id from the request body.
- Listing participants requires the `ADMIN` role, matching the README's "admins can see who joined". Participant email is only exposed on this admin endpoint.
- No new regulated data is stored. Email already exists on `User`; this spec does not add any new personal data field.
- Arcjet protection already covers the routes through the global setup; no per route change is needed here.

**Configuration required**: none. No new environment variables or credentials.

**Critical test scenarios** (each maps to an acceptance criterion):

- Happy path: admin creates an event with defaults, a participant joins below capacity, verifies **AC-3** and that behavior matches **AC-1** defaults.
- Setup validation: create or update with `minParticipants` above `maxParticipants`, or a value below `1`, returns `400`, verifies **AC-1**.
- Read back: `GET /hackathon/:id` shows both capacity fields, verifies **AC-2**.
- Full event: fill to `maxParticipants`, the next join returns `409` "This hackathon is full" and adds no row, verifies **AC-4**.
- Race: two concurrent joins on the last seat, exactly one succeeds and the count stays at the maximum, verifies **AC-5**.
- Existing rules: inactive and ended events still return `400`, a judge join still returns `400`, verifies **AC-6**.
- Leave before start: membership is removed, verifies **AC-7**.
- Leave after start: returns `409`, membership stays, verifies **AC-8**.
- Leave errors: unknown hackathon or not a member returns `404`, verifies **AC-9**.
- Leave with a project: returns `409`, nothing is removed, verifies **AC-10**.
- Rejoin: leave then join again while there is room, verifies **AC-11**.
- Roster and auth: admin lists the roster in join order, participant gets `403`, no session gets `401`, unknown event gets `404`, verifies **AC-12**.
- Wrong role: an admin or other non participant role cannot join, verifies **AC-13**.
- Lower max: admin lowers the max below the current count, no one is removed, new joins are blocked, verifies **AC-14**.

## Build plan

Ordered as Tracer Bullet slices: stand up the thinnest end to end thread (capacity fields plus a capacity aware join that really stores a membership), then thicken it with the full and race rules, then add leave, then widen to the admin roster.

1. Add the two columns and the migration with defaults, add the optional DTO fields, validate effective bounds (`1 <= min <= max`, merging with current values on update), and make sure both reads return the fields. This opens the whole thread from schema to response, satisfies **AC-1** and **AC-2**.
2. Make the join method capacity aware inside one transaction that counts participants and inserts only when the count is below `maxParticipants`, returns `409` "This hackathon is full" otherwise, and keeps the existing inactive, ended, and judge checks. Satisfies **AC-3**, **AC-4**, **AC-5**, and **AC-6**, and the role guard continues to satisfy **AC-13**.
3. Add `DELETE /hackathon/:id/join` with the before start gate, the project existence check, the membership lookup, and the `404` and `409` cases. Satisfies **AC-7**, **AC-8**, **AC-9**, and **AC-10**.
4. Confirm rejoin works through the delete then create path, with the capacity rule still applied. Satisfies **AC-11**.
5. Add `GET /hackathon/:id/participants` for admins, selecting user id, name, email, and joinedAt ordered by joinedAt, with the `401`, `403`, and `404` cases. Satisfies **AC-12**.
6. Smoke pass: walk every criterion, including the lower max below current count case (satisfies **AC-14**) and the concurrency check.

## Consequences

**Positive**:
- A full event is refused with a clear message, and the count cannot overshoot under concurrent joins.
- The leave path gives participants a real exit before the event starts, and rejoin is allowed while there is room.
- Admins finally can see the roster.
- The atomic capacity check reuses the existing serializable transaction pattern, so there is no new mechanism to learn.

**Negative / tradeoffs**:
- The minimum does not block anything on join; it is setup validation and display only, so a "minimum" that someone expects to enforce a floor will not.
- Because joining stays open until `endDate` but leaving closes at `startDate`, a participant who joins after the start can never leave.
- The join path now runs a count query and may retry under serialization contention, which adds some latency under heavy bursts.
- The participants list has no pagination, which is fine at event scale but not for very large events.

**Neutral**:
- One additive migration adds two columns with defaults; existing rows get `40` and `100`, and the change is revertible by reverting the commit.
- `Hackathon` reads gain two fields, which any client that already consumes the full object will see.

## Follow-up

- [ ] Revisit the join and leave asymmetry: if joining after the start should still allow leaving, extend the leave window, or close joining at `startDate`.
- [ ] Add pagination to `GET /hackathon/:id/participants` if the configurable maximum grows large.
- [ ] Consider a `GET /hackathon/mine` endpoint and the `endsAt` after `startsAt` validation, both tracked separately from this slice.
- [ ] Consider surfacing remaining capacity (for example `remaining = maxParticipants - count`) in the hackathon read if organizers want it on the event detail.
