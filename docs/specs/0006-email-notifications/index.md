# 0006. Send account and event emails through one mail service

**Date**: 2026-12-02
**Status**: Accepted

## Summary

This spec adds the six emails a real event needs: verify the account, reset the password, confirm a join, confirm a submission, tell admins about a new submission or a full event, and announce results. All mail goes through one small mail module backed by Resend, with a console fallback in development. Sending never blocks or fails the request that triggered it, and any send failure is logged. One small migration adds `Project.publishedAt`, a nullable stamp set on the first publish, so the submission emails fire once even if a project is unpublished and published again.

## Requirements

**User stories**:
- As a new user, I want a verification email, so that I can confirm my address.
- As a user who forgot my password, I want a reset email, so that I can get back in.
- As a participant, I want a join confirmation, so that I know my seat is real.
- As a participant, I want a submission confirmation, so that I know my project is in.
- As an admin, I want to hear about new submissions and a full event, so that I can run the event.
- As a participant, I want a results email with my rank, so that I know how I did.

**Acceptance criteria** (the contract):
- **AC-1**: A new user who signs up receives a verification email with a working verification link, and following it sets `User.emailVerified` to true through the existing Better Auth flow.
- **AC-2**: A user who asks to reset their password receives a reset email with a working reset link that lets them set a new password through the existing Better Auth flow. A request for an unknown email returns the same generic response and sends nothing.
- **AC-3**: A participant who successfully joins an active event receives a join confirmation email naming the event and giving a next step. A join that fails (full, inactive, ended, duplicate, judge conflict, wrong role) sends no email.
- **AC-4**: The first time a participant publishes their project (`Project.publishedAt` goes from null to set on the `DRAFT` to `PUBLISHED` transition), they receive a submission confirmation email naming the project and the event. `publishedAt` stays set after an unpublish, so an unpublish followed by a republish, or any repeat publish call, sends no second confirmation.
- **AC-5**: The first time a project is published (`Project.publishedAt` goes from null to set), every user with the `ADMIN` role receives a new submission email naming the event and the project. Each admin gets one email per project, not one per publish call.
- **AC-6**: When the join that fills the event brings the participant count to `maxParticipants`, every user with the `ADMIN` role receives an event full email naming the event. It is sent once, on that join, and not on later rejected joins.
- **AC-7**: The first time an organizer publishes results, every participant who has a `PUBLISHED` project receives a results email naming the event and, when their rank is known, their rank and project title. A participant whose scoring is incomplete gets the announcement without a rank. Publishing results again sends nothing.
- **AC-8**: Every send is fire and forget. A provider error or timeout never fails the request that triggered it. The failure is logged with the email type, the user id, and the error only, never the address, a token, or the email body.
- **AC-9**: When `RESEND_API_KEY` is absent, the app logs the rendered email to the console instead of calling Resend (the logged line names the type, recipient, and subject, not the token). In production (`NODE_ENV=production`) a missing key stops the app at startup with a clear message.
- **AC-10**: Every email is sent from the shared configured sender and includes both an HTML body and a plain text body.
- **AC-11**: This feature adds no new public endpoint. Verification and reset stay on the existing Better Auth routes, protected by Better Auth's built in rate limit and Arcjet.

## Decision

**Chosen option**: Option 1, Resend behind a global `MailModule` and `MailService`, with plain TypeScript HTML and text templates, Better Auth's built in verification and reset callbacks wired to the shared transport, and fire and forget sending with no retry.

All six emails read existing tables; one additive migration adds a nullable `Project.publishedAt` column, and no new table is needed. The provider call lives in a plain function that both the Nest `MailService` and `src/lib/auth/auth.ts` can call, because Better Auth is built outside the Nest container. Feature services inject `MailService` and trigger sends only on the state transition that matters.

**Implementation skills**: none used for this design.

## Feature design

**Data model sketch**:
- No new entity. `User` (email, name, role) supplies every recipient and the `ADMIN` set.
- `Hackathon` supplies the event name, `maxParticipants`, `resultsPublishedAt`, and `authorId`.
- `HackathonParticipant` supplies join events and the participant set.
- `Project` supplies the author, title, `status` (`DRAFT`, `PUBLISHED`), and `publishedAt` (null until the first publish, then set and never cleared).
- `Criterion`, `HackathonJudge`, and `Score` feed the existing ranking helper to produce a participant's rank.
- Better Auth's existing `user`, `session`, and `verification` tables carry the verify and reset tokens; this feature changes no columns.
- One additive migration adds nullable `Project.publishedAt` (`DateTime?`). No new table is required.

**State transitions**:
- Account: `emailVerified` false to true on a valid verification link (Better Auth).
- Project: `DRAFT` to `PUBLISHED` sets `publishedAt` when it was null and triggers the submission confirmation and the admin new submission email, only on that null to set transition. `unpublish` returns status to `DRAFT` but leaves `publishedAt` set, so a republish sends nothing.
- Event: participant count from `maxParticipants - 1` to `maxParticipants` triggers the event full email, only on the join that makes the count equal the cap.
- Results: `resultsPublishedAt` null to set triggers the results emails, only on the first publish.

**API surface** (existing routes that now send mail; no route is added):

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `/api/auth/sign-up/email` | POST | email, password, name | Better Auth result | public | unchanged; a failed sign up sends no mail |
| `/api/auth/send-verification-email` | POST | email | generic success | public, rate limited | unchanged |
| `/api/auth/request-password-reset` | POST | email | generic success | public, rate limited | unchanged |
| `/api/auth/reset-password` | POST | token, new password | success | public, rate limited | unchanged |
| `/hackathon/:id/join` | POST | path id | membership | session, `PARTICIPANT` | unchanged; only a successful join sends |
| `/hackathon/:hackathonId/projects/:projectId/publish` | POST | path ids | project | session, owner | unchanged; only the first transition sends |
| `/hackathon/:hackathonId/publish-results` | POST | path id | hackathon | session, `ADMIN` | unchanged; only the first publish sends |

**Value sourcing** (every value each send produces or displays names its source):

| Action | Value produced / displayed | Source |
|---|---|---|
| Verification email | recipient, verification link | Better Auth `sendVerificationEmail({ user, url, token })` callback; `user.email` |
| Reset email | recipient, reset link | Better Auth `sendResetPassword({ user, url, token })` callback; `user.email` |
| Join confirmation | event name, recipient | `Hackathon.name`; `User.email` via `session.user.id` |
| Submission confirmation | project title, event name, recipient, trigger | `Project.title`, `Hackathon.name`, `Project.user.email`; trigger when `Project.publishedAt` is null on the publish call |
| Admin new submission | admins, event name, project title, trigger | `User` where `role = ADMIN`; `Hackathon.name`; `Project.title`; trigger when `Project.publishedAt` is null on the publish call |
| First publish stamp | `Project.publishedAt` | set from the database's current time (`now`) on the first `DRAFT` to `PUBLISHED` transition, never cleared |
| Admin event full | admins, event name | `User` where `role = ADMIN`; `Hackathon.name`; cap from `Hackathon.maxParticipants` |
| Results email | recipients, event name, rank, project title | `HackathonParticipant` joined to `Project` where `status = PUBLISHED`; rank from the existing `rankProjects` output in `src/module/results/ranking.ts`; `Project.title` |
| All sends | sender address, sender name, reply to | `MAIL_FROM`, `MAIL_FROM_NAME`, optional `MAIL_REPLY_TO` |
| All sends | subject, HTML body, text body | the template function for that email type |

**Key invariants**:
- Mail is reached only through an injected `MailService`; no feature module constructs a mail client or calls Resend directly.
- The provider call is one plain function shared by `MailService` and `src/lib/auth/auth.ts`; the auth file must not reach into the Nest container.
- A send is triggered only after the existing authorization and state checks succeed, and only on a first transition.
- `Project.publishedAt` is set once on the first publish and never cleared; every publish email keys on that null to set transition.
- A send failure is caught and logged; it never propagates to the caller.
- No token, email body, or recipient address is written to logs.
- `MailModule` is global and imported once in `AppModule`, matching the `src/lib` convention.

**Security model**:
- No new authorization rules. Each email fires only inside a flow whose guards already passed (Better Auth for account mail, `AuthGuard` and `Roles` for join, publish, and results).
- Recipients are resolved on the server: `session.user.id` for the actor, `Project.user` for the author, and `User where role = ADMIN` for admin mail. No recipient address is taken from a request body.
- Email addresses are personal data. Failure logs carry only the email type and user id.
- Verification and reset remain on the public Better Auth routes, which already apply their own rate limit plus the global Arcjet protection.
- Emails are transactional (account and event notices), not marketing, so no unsubscribe link is added in this pass.

**Configuration required**:
- `RESEND_API_KEY`: Resend API key. Required in production; absence falls back to the console transport outside production.
- `MAIL_FROM`: the sender address, for example `no-reply@yourdomain.com`. Must be on a domain verified in Resend in production.
- `MAIL_FROM_NAME`: the sender display name, for example `Hackathon`.
- `MAIL_REPLY_TO` (optional): a reply address if you want replies to reach a real inbox.
- `NODE_ENV`: decides whether a missing `RESEND_API_KEY` is fatal (production) or falls back to console logs.

**Critical test scenarios** (each maps to an acceptance criterion):
- Happy path account mail: sign up sends a verification email whose link verifies the account; forgot password sends a reset email whose link resets the password, verifies **AC-1** and **AC-2**.
- No enumeration: forgot password for an unknown address returns the generic response and sends nothing, verifies **AC-2**.
- Happy path event mail: a successful join, a first publish, the fill to capacity, and a first results publish each send the expected email to the expected recipients, verifies **AC-3**, **AC-4**, **AC-5**, **AC-6**, and **AC-7**.
- No duplicates: unpublish then republish, repeat publish, and repeat results publish send no second email, verifies **AC-4** and **AC-7**.
- Incomplete rank: a participant with a published project but incomplete scoring gets the results announcement with no rank, verifies **AC-7**.
- Failure isolation: force the provider to throw, and the triggering request still succeeds while one log line with type, user id, and error is written with no address or token, verifies **AC-8**.
- Missing key: without `RESEND_API_KEY`, development logs the rendered email and does not call Resend; with `NODE_ENV=production` the app refuses to start, verifies **AC-9**.
- Body shape: each email has a subject, an HTML body, and a text body from the shared sender, verifies **AC-10**.
- Surface unchanged: no new route exists, and the verify and reset routes still enforce their rate limit, verifies **AC-11**.

## Build plan

Ordered as Tracer Bullet slices: stand up the thin end to end mail thread first (one real email from a feature action to a provider or console), then thicken it one trigger at a time.

1. Add the nullable `Project.publishedAt` column with one additive migration and apply it to the database. Satisfies **AC-4** and **AC-5**.
2. Add `src/lib/mail/mail.transport.ts` (the plain send function with the Resend call and the console fallback), `mail.templates.ts` (a typed template per email, returning subject, HTML, and text), `mail.service.ts`, and a `@Global()` `mail.module.ts`. Add env handling so a missing key is fatal only in production. Satisfies **AC-9** and **AC-10**.
3. Wire the transport into `src/lib/auth/auth.ts` as Better Auth's `sendVerificationEmail` and `sendResetPassword` callbacks, with verification sent on sign up and not required for actions. Confirm the exact config keys against the installed Better Auth version. Satisfies **AC-1**, **AC-2**, and **AC-11**.
4. Inject `MailService` into `HackathonService.join` and send the join confirmation only after a successful join. Satisfies **AC-3**.
5. Inject `MailService` into `ProjectService.publish`, set `Project.publishedAt` when it was null, and send the author confirmation only on that null to set transition. Satisfies **AC-4**.
6. In the same null to set publish transition, notify every `ADMIN` user, and in the join transition notify every `ADMIN` user when the count reaches `maxParticipants`. Satisfies **AC-5** and **AC-6**.
7. In `ResultsService.publishResults`, after the first successful publish, load the ranked rows and send each participant with a `PUBLISHED` project their results email, including rank and title only when rank is known. Satisfies **AC-7**.
8. Harden the shared send path so every caller catches and logs failures with type, user id, and error only, then run a smoke pass across all six emails, the no duplicate cases, the incomplete rank case, and the failure cases. Satisfies **AC-8** and confirms **AC-1** through **AC-11**.

## Consequences

**Positive**:
- All six emails come from one small module, so a provider change touches one file.
- Feature flows never fail because mail failed, which keeps event day stable.
- The console fallback means local development and tests need no provider account.
- Better Auth supplies the token handling for verify and reset, so this feature never manages those tokens itself.

**Negative / tradeoffs**:
- No retry and no outbox means a provider outage silently loses emails; only the log records it.
- Resend becomes a dependency, with its API, pricing, and domain verification to manage.
- Plain HTML templates are less pretty and harder to compose than a component library, and there is no preview tool.
- Personal results depend on the existing ranking helper; if ranking changes, the email copy can drift unless it reuses the same output.
- Verification is sent but not enforced, so an unverified account can still take part, by choice.
- `publishedAt` stays set after an unpublish, so a project that is unpublished and republished stays marked as already confirmed, which is intended but means the stamp is not a live "is live now" signal.

**Neutral**:
- One additive migration adds nullable `Project.publishedAt`; the other sends use existing reads and add no table.
- `src/lib` gains a mail area, which should be reflected in `src/lib/AGENTS.md` by the sync step.
- Better Auth sign up behaviour may change slightly once email verification is enabled; verify against the installed version during the build.

## Follow-up

- [ ] Feature 11 (logging and error tracking) should replace the plain logger used for send failures with the structured logger.
- [ ] Verify the sending domain in Resend and set up SPF and DKIM before a real event, so mail is not marked as spam.
- [ ] Confirm the installed Better Auth version's exact keys for sending verification on sign up and for keeping verification non blocking, and adjust the config if the names differ.
- [ ] Revisit a durable outbox with retry if lost or duplicate mail becomes a real problem; the fire and forget choice is deliberate for now.
- [ ] Add an unsubscribe or preference path only if event mail grows beyond transactional notices.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).
