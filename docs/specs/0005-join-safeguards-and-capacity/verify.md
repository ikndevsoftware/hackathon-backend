# Verify: join safeguards and capacity · spec 0005 · updated 2026-12-01

_Steps derived from spec 0005 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## Commands

- [x] As an admin, `POST /hackathon` with no capacity fields, then `GET /hackathon/:id` → `minParticipants` 40 and `maxParticipants` 100 on both create and read; `GET /hackathon` also shows both fields → AC-1, AC-2 · source: `Hackathon.minParticipants` and `Hackathon.maxParticipants` defaults
- [x] `POST /hackathon` with `minParticipants` 200 → 400 with a clear field message, no hackathon created; `PATCH /hackathon/:id` with `maxParticipants` 30 while `minParticipants` is 40 → 400, no change; `PATCH` sending only `name` → both bounds unchanged → AC-1 · source: request body merged with current values
- [x] As a participant, `POST /hackathon/:id/join` on an active, not ended event with room → 200 `data` row has `id`, `hackathonId`, `userId`, `joinedAt` → AC-3 · sources: `session.user.id`, path `:id`, `HackathonParticipant.joinedAt` default
- [x] Fill the event to `maxParticipants`, then `POST /hackathon/:id/join` as another participant → 409 "This hackathon is full", and the membership count is unchanged → AC-4 · source: count of `HackathonParticipant` vs `Hackathon.maxParticipants`
- [x] Two concurrent `POST /hackathon/:id/join` calls on the last seat → exactly one 200, the other 409, and the membership count equals `maxParticipants` (never above); change `maxParticipants` on a second event and repeat to confirm the column drives the limit → AC-5 · source: count inside the serializable join transaction
- [x] `POST /hackathon/:id/join` on an inactive event → 400; on an ended event → 400; as a user who is a judge on the event → 400 → AC-6 · sources: `Hackathon.isActive`, `Hackathon.endDate`, `HackathonJudge` row
- [x] As a joined participant, `DELETE /hackathon/:id/join` while now is before `startDate` → 200, membership row removed; move `startDate` to the future on another event to confirm the start date, not the end date, gates this → AC-7 · source: `Hackathon.startDate`
- [x] `DELETE /hackathon/:id/join` after `startDate` → 409, membership row stays → AC-8 · source: `Hackathon.startDate`
- [x] `DELETE /hackathon/does-not-exist/join` → 404; `DELETE /hackathon/:id/join` as a participant who never joined → 404 → AC-9
- [x] As a participant who owns a project in the event, `DELETE /hackathon/:id/join` → 409 with a clear message; the membership row and the project both still exist (vary which participant owns the project) → AC-10 · source: `Project` where `hackathonId` and `userId` match
- [x] Leave before start, then `POST /hackathon/:id/join` again while active, not ended, and with room → 200, membership recreated → AC-11
- [x] As an admin, `GET /hackathon/:id/participants` → 200 list of `{ id, name, email, joinedAt }` in `joinedAt` order; as a participant → 403; with no session → 401; unknown hackathon → 404 → AC-12 · sources: `User.id`, `User.name`, `User.email`, `HackathonParticipant.joinedAt`
- [x] As an admin (or any non `PARTICIPANT` role), `POST /hackathon/:id/join` → 403 → AC-13
- [x] As an admin, lower `maxParticipants` below the current participant count via `PATCH` → 200, no participant removed, and a new `POST /hackathon/:id/join` returns 409 until the count drops below the new maximum → AC-14 · source: `Hackathon.maxParticipants` column

## Acceptance-criteria coverage

- AC-1 by defaults and bound validation · AC-2 by reads · AC-3 by a normal join · AC-4 by the full event · AC-5 by the last-seat race · AC-6 by inactive/ended/judge joins · AC-7 by leave before start · AC-8 by leave after start · AC-9 by unknown event and non-member · AC-10 by leave with a project · AC-11 by leave then rejoin · AC-12 by the admin roster and its auth cases · AC-13 by a non participant join · AC-14 by lowering the max below the count.
