# 0004. Bootstrap the first admin and manage roles safely

**Date**: 2026-11-30
**Status**: In Progress

## Summary

This spec covers how a fresh environment gets its first admin, and how admins change other users' roles safely. One documented command, `pnpm db:seed`, creates the first admin from two environment values. Admins can promote or demote other users, an admin can never change their own role, and the system never reaches zero admins, even when two admins demote each other at the same moment. A demoted admin's sessions are revoked. No new database tables are needed.

## Requirements

**User stories**:
- As an operator, I want to create the first admin with one documented command, so that I never edit the database by hand.
- As an admin, I want to promote or demote users, so that access stays current without locking myself or the event out.
- As a signed in user, I want to read my own profile and role, so that I know what I am allowed to do.

**Acceptance criteria** (the contract):

- **AC-1**: Running `pnpm db:seed` with `ADMIN_EMAIL` and `ADMIN_PASSWORD` set in an environment with no admin creates exactly one user with role `ADMIN`, `emailVerified` true, name from `ADMIN_NAME` or `Admin`, and a password that works on the existing sign in.
- **AC-2**: The seed is idempotent. When at least one `ADMIN` already exists, it makes no change, exits with success, and prints a clear message.
- **AC-3**: When `ADMIN_EMAIL` already belongs to a non admin user and no admin exists, the seed exits with a non zero code, names the email in its message, and leaves that user's role unchanged.
- **AC-4**: When `ADMIN_EMAIL` or `ADMIN_PASSWORD` is missing, the seed exits with a non zero code, names the missing variable, and creates nothing.
- **AC-5**: When `ADMIN_PASSWORD` is shorter than 8 characters, the seed exits with a non zero code, states the minimum, and creates nothing.
- **AC-6**: An `ADMIN` can set another user's role to `PARTICIPANT` or `ADMIN` through `PATCH /user/:id/role`, and the response returns the updated user with the new role.
- **AC-7**: An admin cannot change their own role. The request returns `403` and the role is unchanged.
- **AC-8**: When two admins demote each other at the same moment (a concurrency race), the system never reaches zero admins: exactly one request succeeds with `200`, the other returns `409`, and at least one `ADMIN` remains. Note: a single admin can never demote the last admin because self change is blocked by AC-7, so the last admin case only arises through the concurrent race.
- **AC-9**: Setting a user to the role they already have returns `409` and makes no change.
- **AC-10**: A non admin calling `PATCH /user/:id/role` receives `403`, and an unauthenticated caller receives `401`.
- **AC-11**: An unknown user id returns `404`, and a role value outside the enum returns `400` with the field error.
- **AC-12**: When an admin is demoted to `PARTICIPANT`, that user's existing sessions are revoked, so an old session cannot act as admin.
- **AC-13**: A signed in user can read their own id, name, email, and role at `GET /user/me`, and `GET /user/all` stays available to admins only.
- **AC-14**: Each successful role change writes one log line naming the actor id, the target id, and the new role.

**Out of scope**: hackathon create, read, update, and delete. Those already exist in `src/module/hackathon/` and are the "event setup" an admin does after getting access.

## Decision

**Chosen option**: Option 1, a Prisma seed script run through `pnpm db:seed`, for the first admin, plus a role change endpoint inside the existing user module.

The seed creates the first admin through Better Auth so the password hashes the same way sign in expects, then sets the role and marks the email verified. Role changes go through a Nest controller and service that reuse the existing `AuthGuard` and `Roles(['ADMIN'])` pattern.

## Feature design

**Data model sketch**:
No new tables and no migration. The feature reuses the current model:

- `User.role` (enum `Role`: `PARTICIPANT`, `ADMIN`, default `PARTICIPANT`) is the single source of truth for authorization.
- `User.emailVerified` is set to true for the seeded admin so a later email verification feature does not lock out the first admin.
- `Account` holds the hashed credential Better Auth creates during seed sign up.
- `Session` rows for a user are deleted when that user is demoted to `PARTICIPANT`.

**State transitions**:
`User.role` moves `PARTICIPANT` to `ADMIN` (promote) and `ADMIN` to `PARTICIPANT` (demote). Both directions are admin driven, never self driven, and the demote direction is blocked when it would leave zero admins.

**API surface**:

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `PATCH /user/:id/role` | PATCH | `id`: path string (req), `role`: `PARTICIPANT` or `ADMIN` (req) | updated user: `id`, `name`, `email`, `role` | session, `ADMIN` | `400` invalid role, `401` no session, `403` not admin or self change, `404` unknown user, `409` same role or the concurrent last admin race |
| `GET /user/me` | GET | none | current user: `id`, `name`, `email`, `role` | session | `401` no session |
| `GET /user/all` | GET | none | list of users | session, `ADMIN` | `401` no session, `403` not admin |
| `pnpm db:seed` (script, not HTTP) | n/a | env `ADMIN_EMAIL`, `ADMIN_PASSWORD`, optional `ADMIN_NAME` | process exit code and console message | database access | non zero exit on missing env, short password, or email clash |

**Value sourcing**:

| Action | Value produced / displayed | Source |
|---|---|---|
| Seed creates admin | admin email | `ADMIN_EMAIL` env |
| Seed creates admin | admin password | `ADMIN_PASSWORD` env |
| Seed creates admin | admin name | `ADMIN_NAME` env, default `Admin` |
| Seed creates admin | email verified flag | set to true by the seed |
| Seed checks state | whether an admin already exists | query `User` where `role = ADMIN` |
| Seed checks clash | whether the email is taken | query `User` where `email = ADMIN_EMAIL` |
| Role change | actor id | `session.user.id` |
| Role change | target id | route param `:id` |
| Role change | new role | request body `role`, validated against the `Role` enum |
| Role change | current role | `User.role` column |
| Role change | admin count for the last admin guard | count of `User` where `role = ADMIN`, inside the same `SERIALIZABLE` transaction, retried on a serialization conflict |
| Role change | response user fields | `User` row after update |
| Role change log | actor id, target id, new role | values above passed to the Nest `Logger` |
| Session revocation | sessions to delete | `Session` rows where `userId` equals the target id |
| `GET /user/me` | current user fields | `session.user` and the `User` row |

**Key invariants**:
- A role value is always one of the enum members.
- A user can never change their own role.
- The system never reaches zero admins through this feature, including when two admins demote each other at the same moment (enforced by a `SERIALIZABLE` transaction with bounded retry).
- The seed never changes an existing user's role.
- A demotion always revokes that user's sessions.

**Security model**:
- Only role `ADMIN` may change roles. Authentication uses the existing Better Auth session through `AuthGuard`.
- Self change is always denied, even for an admin.
- The last admin guard runs in a `SERIALIZABLE` transaction with bounded retry on a serialization conflict, so a concurrent pair of demotions cannot both pass the count check. The losing request re-reads the committed state, sees a single admin, and returns `409`.
- Demotion deletes the target's sessions so an old session cannot keep admin power.
- No new regulated data is stored. User email and role already exist. No secrets are stored in code or the database; the seed password comes from the environment only.

**Configuration required**:
- `ADMIN_EMAIL`: email for the first admin, read by the seed.
- `ADMIN_PASSWORD`: password for the first admin, minimum 8 characters, read by the seed.
- `ADMIN_NAME`: optional display name for the first admin, default `Admin`.
- `package.json` script `db:seed`: runs `tsx prisma/seed.ts`.

**Critical test scenarios** (each maps to an acceptance criterion):

- Happy path: fresh database, run `pnpm db:seed`, sign in as the new admin, promote a participant through `PATCH /user/:id/role`, verifies **AC-1** and **AC-6**.
- Idempotency: run the seed twice, the second run makes no change and succeeds, verifies **AC-2**.
- Seed failures: missing env, short password, and an email that belongs to a participant each exit non zero with a clear message and change nothing, verifies **AC-3**, **AC-4**, **AC-5**.
- Safety conflicts: same role returns `409`, self change returns `403`, verifies **AC-7** and **AC-9**.
- Last admin race: two admins demote each other at the same moment, exactly one request returns `200` and the other returns `409`, and one `ADMIN` remains, verifies **AC-8**.
- Auth and validation: a participant gets `403`, no session gets `401`, an unknown id gets `404`, a bad role gets `400`, verifies **AC-10** and **AC-11**.
- Session revocation: after a demotion, the demoted user's previous session can no longer call an admin endpoint, verifies **AC-12**.
- Read surface: `GET /user/me` returns the caller, `GET /user/all` stays admin only, verifies **AC-13**.
- Logging: a successful role change writes one log line with actor, target, and new role, verifies **AC-14**.

## Build plan

Ordered as Tracer Bullet slices: stand up the thinnest end to end thread (a seed that really creates one admin), then dirty the thread with every rule, then widen to the read surface and docs.

1. Add the `db:seed` script, the seed file, and the env keys, and create one admin through Better Auth with name and `emailVerified` set. This proves the whole credential path works, satisfies **AC-1**.
2. Harden the seed with the existing admin no op, the email clash failure, the missing env failure, and the minimum password failure, satisfies **AC-2**, **AC-3**, **AC-4**, **AC-5**.
3. Add the role update DTO, the `PATCH /user/:id/role` controller route, and the service method that updates an admin chosen target, satisfies **AC-6**, **AC-10**, **AC-11**.
4. Add the safety rules in the service: block self change, return conflict for the same role, run the last admin guard inside a `SERIALIZABLE` transaction with bounded retry so the concurrent demotion loser gets `409`, and revoke sessions on demotion, satisfies **AC-7**, **AC-8**, **AC-9**, **AC-12**.
5. Add the role change log line through the Nest `Logger`, satisfies **AC-14**.
6. Add `GET /user/me`, and keep `GET /user/all` admin only, satisfies **AC-13**.
7. Document the command in the README with the env keys, add the keys to `.env.example`, then run the smoke pass across every criterion, satisfies **AC-1** through **AC-14**.

## Consequences

**Positive**:
- A fresh environment gets a working admin with one documented command, no manual database edits.
- Role changes reuse the existing guard and role enum, so there is no parallel permission system.
- Session revocation on demotion closes the window where an old admin session keeps power.
- No migration and no new dependency, because `tsx` and Better Auth are already installed.

**Negative / tradeoffs**:
- The seed needs database credentials and environment values, so it is an operator action, not a self service flow.
- Role history is only in logs, so there is no durable, queryable audit trail yet.
- The last admin guard runs at `SERIALIZABLE` isolation, so concurrent admin changes serialize and a losing transaction retries, which adds latency under contention.
- `GET /user/all` has no pagination, which is fine at hackathon scale but not at large user counts.

**Neutral**:
- Three environment values are added and must be documented.
- The seed depends on Better Auth's sign up path, so a future auth change must keep that path usable outside the Nest container.

## Follow-up

- [ ] Restrict `GET /user/:id` to an admin or the user themselves, since it currently returns email and role to any signed in user.
- [ ] Add a durable role change audit table when the slice 3 logging and error tracking feature lands.
- [ ] Add pagination to `GET /user/all` if the user count grows past hackathon scale.
- [ ] Consider an index on `User.role` if the admin count query shows up in profiling.
- [ ] Watch for interactive transaction start timeouts on the remote database (`Unable to start a transaction in the given time`). Set the transaction `maxWait` and `timeout` options and retry the transient failure so a valid role change does not return an unexpected `500`.

## Rationale

Reasoning, options, and tradeoffs: see [rationale.md](rationale.md).
