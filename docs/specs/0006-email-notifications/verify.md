# Verify: email notifications · spec 0006 · updated 2026-12-02
_Steps derived from spec 0006 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual
- [x] Sign up a new user, then check the console fallback log shows `type=verification`, the new address, and a subject; open the link and confirm `User.emailVerified` becomes true → AC-1, AC-10
- [x] Request a password reset for a known address, open the email link, set a new password, then sign in with it → AC-2
- [x] Request a password reset for an unknown address, expect the same generic response and no email → AC-2
- [x] Join an active event as a participant, expect a join confirmation that names the event → AC-3
- [x] Attempt a join that fails (inactive, ended, full, duplicate, judge conflict, wrong role), expect no email → AC-3
- [x] First publish of a DRAFT project sends the author a submission confirmation and each admin a new submission email, both naming the project and event → AC-4, AC-5
- [x] Unpublish then republish, and publish again, expect no second author or admin email → AC-4, AC-5
- [x] Join that brings the count to `maxParticipants` sends each admin one event full email; later rejected joins send none → AC-6
- [x] First results publish sends each participant with a PUBLISHED project a results email, with rank and title when rank is known and the announcement without a rank when scoring is incomplete → AC-7
- [x] Publish results a second time, expect no email → AC-7
- [x] Force the provider to fail (invalid `RESEND_API_KEY`), confirm the triggering request still succeeds and exactly one log line carries the type, user id, and error, with no address, token, or body → AC-8
- [x] Run without `RESEND_API_KEY` outside production, confirm the rendered email is logged (type, recipient, subject) and Resend is not called → AC-9
- [x] Run with `NODE_ENV=production` and no `RESEND_API_KEY`, confirm startup fails with a clear message → AC-9
- [x] Open any delivered email, confirm it has a subject, an HTML body, and a plain text body, all from the shared `MAIL_FROM` sender → AC-10
- [x] Confirm no new route was added and verify and reset still run only on the existing Better Auth routes with their rate limit → AC-11

## Value sourcing
- [x] Verification recipient and link come from the Better Auth `sendVerificationEmail` callback (`user.email` plus the generated `url`); sign up two different addresses and confirm each goes to its own inbox → AC-1
- [x] Reset recipient and link come from the `sendResetPassword` callback (`user.email` plus `url`) → AC-2
- [x] Join event name comes from `Hackathon.name` and recipient from the session user; join two events and confirm each email names the right event → AC-3
- [x] Submission confirmation title and event come from `Project.title` and `Hackathon.name`, recipient from `Project.user.email` → AC-4
- [x] Admin new submission recipients are exactly the users with role `ADMIN`, event name from `Hackathon.name`, title from `Project.title` → AC-5
- [x] `Project.publishedAt` is set from the database current time on the first `DRAFT` to `PUBLISHED` transition and stays set after an unpublish → AC-4, AC-5
- [x] Admin event full cap comes from `Hackathon.maxParticipants`; fill a lower cap event and confirm it fires at that number → AC-6
- [x] Results recipients come from `HackathonParticipant` joined to `Project` where status is `PUBLISHED`, and rank comes from the shared `rankProjects` output → AC-7
- [x] Sender name, address, and optional reply to come from `MAIL_FROM`, `MAIL_FROM_NAME`, and `MAIL_REPLY_TO`; change them and confirm the next send reflects the change → AC-10
- [x] Subject, HTML body, and text body come from the template for that email type → AC-10

## Commands
- [x] `pnpm db:generate` then `pnpm db:migrate` → the `add_project_published_at` migration applies with no error → AC-4
- [x] `pnpm build` → passes → AC-1 through AC-11
- [x] `pnpm lint` → passes → AC-1 through AC-11
- [x] Query `information_schema.columns` for `project.publishedAt` → a nullable `timestamp without time zone` column exists → AC-4

## Acceptance-criteria coverage
- AC-1 covered by sign up verification step and the verification sourcing row
- AC-2 covered by reset happy path, the unknown address step, and the reset sourcing row
- AC-3 covered by the join success step, the failed join step, and the join sourcing row
- AC-4 covered by the first publish step, the republish step, and the publishedAt sourcing row
- AC-5 covered by the first publish admin step, the republish step, and the admin sourcing row
- AC-6 covered by the capacity join step and the lower cap sourcing row
- AC-7 covered by the results publish step, the repeat publish step, and the results sourcing row
- AC-8 covered by the forced provider failure step
- AC-9 covered by the missing key development step and the production startup step
- AC-10 covered by the body shape step and the sender sourcing row
- AC-11 covered by the surface unchanged step
