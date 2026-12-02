# Verify: admin access and event setup · spec 0004 · updated 2026-12-01

_Steps derived from spec 0004 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## Commands

- [x] On a fresh database, run `ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=changeme123 pnpm db:seed` → exit 0, message says the admin was created, and signing in with those credentials works; the user has role `ADMIN`, `emailVerified` true, and name `Admin` unless `ADMIN_NAME` was set → AC-1 · sources: `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`, emailVerified set true
- [x] Run `pnpm db:seed` a second time with the same values → exit 0, message "An admin already exists. Nothing to do.", no user changed → AC-2 · source: count of `User` where `role = ADMIN`
- [x] On a database with no admin, set `ADMIN_EMAIL` to an email that belongs to a participant → exit non zero, message names that email, and the participant's role is unchanged → AC-3 · source: `User` where `email = ADMIN_EMAIL`
- [x] Run `pnpm db:seed` with `ADMIN_EMAIL` unset → exit non zero, message names `ADMIN_EMAIL`, nothing created; repeat with `ADMIN_PASSWORD` unset → names `ADMIN_PASSWORD`, nothing created → AC-4
- [x] Run `ADMIN_EMAIL=x@example.com ADMIN_PASSWORD=short pnpm db:seed` → exit non zero, message states the 8 character minimum, nothing created → AC-5
- [x] As an admin, `PATCH /user/:id/role` with `{"role":"ADMIN"}` on a participant → 200, response `data` has the updated `id`, `name`, `email`, `role`; repeat with `{"role":"PARTICIPANT"}` → 200 and role is `PARTICIPANT` → AC-6 · sources: actor id `session.user.id`, target id path param, new role body
- [x] As an admin, `PATCH /user/<own id>/role` → 403 "You cannot change your own role", role unchanged; read the DB to confirm → AC-7
- [x] With two admins A and B, send `PATCH /user/<B>/role {"role":"PARTICIPANT"}` as A and `PATCH /user/<A>/role {"role":"PARTICIPANT"}` as B at the same moment → exactly one returns `200`, the other returns `409`, and the database still has one `ADMIN` → AC-8 · source: count of `User` where `role = ADMIN` inside a `SERIALIZABLE` transaction with retry
- [x] `PATCH` a user to the role they already have → 409 "User already has that role", no change → AC-9 · source: `User.role` column
- [x] As a participant, `PATCH /user/:id/role` → 403; with no session cookie → 401 → AC-10
- [x] `PATCH /user/does-not-exist/role` → 404; `PATCH /user/<id>/role` with `{"role":"SUPER"}` → 400 with a `role` field error → AC-11
- [x] Promote a participant to admin, capture their session cookie, then demote them to `PARTICIPANT`; reuse the old cookie on an admin route → 401, the session is gone → AC-12 · source: `Session` rows where `userId` equals the target
- [x] As a signed in user, `GET /user/me` → 200 with `id`, `name`, `email`, `role`; as a participant `GET /user/all` → 403; as an admin → 200 → AC-13 · sources: `session.user` and the `User` row
- [x] Perform a successful role change → one log line from `UserService` names the actor id, the target id, and the new role → AC-14

## Acceptance-criteria coverage

- AC-1 covered by seed happy path · AC-2 by seed second run · AC-3 by email clash · AC-4 by missing env · AC-5 by short password · AC-6 by promote/demote · AC-7 by self change · AC-8 by the concurrent demotion race · AC-9 by same role · AC-10 by participant/no session · AC-11 by unknown id/bad role · AC-12 by session reuse after demotion · AC-13 by /user/me and /user/all · AC-14 by the log line.
