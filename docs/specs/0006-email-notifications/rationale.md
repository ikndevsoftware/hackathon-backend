# 0006. Rationale

## Context

The API already handles accounts, joining, submissions, judging, and results, but it sends no email. A real event needs people to verify an address, recover a password, and hear that their join, submission, and results are real, while organizers need to know about submissions and a full event. Without mail, password recovery is impossible and participants are guessing whether an action worked.

The project runs NestJS 12 on Node 24 with Better Auth already owning sign up, sign in, and the session. Better Auth can send verification and reset mail, but only if the app supplies a sender. There is no mail code today, and `AGENTS.md` already names the intended home: `src/lib/mail/mail.module.ts` and `mail.service.ts`.

The scale is one hackathon at a time, between 40 and 100 participants, so expected volume is small. The dominant constraints are reliability on event day, low operational overhead for a small team, and not blocking or failing user actions when the mail provider has a bad minute.

## Options considered

### Option 1: Resend behind a global mail module (chosen)

Use Resend as the provider, wrapped in one plain transport function and a global `MailService`, with typed plain TypeScript templates, Better Auth's built in callbacks for verify and reset, and fire and forget sending.

**Pros**:
- Small, clean Node API and a global module that matches the existing infrastructure convention.
- Generous free tier and fast setup for a small event.
- One transport function can serve both the Nest service and the out of container Better Auth config.

**Cons**:
- A vendor dependency, plus domain verification and its pricing to manage.
- No built in retry or queue, so a lost send is only visible in logs.

### Option 2: Postmark

Use Postmark, a provider known for transactional deliverability, behind the same module shape.

**Pros**:
- Strong deliverability reputation for transactional mail.
- Mature and predictable.

**Cons**:
- More setup and usually higher cost for the same small volume.
- The extra reliability matters less than the simpler developer path at this scale.

### Option 3: Amazon SES

Send through SES over the AWS SDK.

**Pros**:
- Cheapest at volume.
- Very reliable infrastructure.

**Cons**:
- More AWS setup, IAM, and a sandbox exit process before real sending.
- The cost advantage does not matter at 100 participants.

### Option 4: Nodemailer over SMTP

Use Nodemailer against any SMTP host, with a local catcher such as Mailpit in development.

**Pros**:
- Provider agnostic and easy to swap hosts.
- A local catcher gives a real inbox view while developing.

**Cons**:
- You own the SMTP account and its deliverability.
- More moving pieces than a single API call for this team.

### Delivery model

We compared awaiting the send inline, fire and forget, and a durable outbox with a background drain. Inline awaiting makes a slow provider slow the user's request and risks failing it. An outbox is the durable answer but adds a table, a worker, and new failure modes for a feature whose volume is small. Fire and forget with a caught, logged failure keeps user actions fast and stable, and matches the scope's "send failures logged" wording. No retry is accepted for now, and the resource can be requested again by the user for account mail.

### Template approach

We compared plain TypeScript HTML and text functions, React Email components, and provider hosted templates. React Email adds React to a backend that has none. Provider hosted templates move content into a dashboard and couple it to the provider. Plain typed functions keep the templates in the repo, easy to test, with no new framework.

## Rationale

Resend is the best fit for a small team that wants the least setup with a clean Node path, and the cost difference at this volume is negligible. Wrapping it in one global module and a shared plain transport function keeps the provider isolate, satisfies the `AGENTS.md` infrastructure convention, and solves the real wrinkle that Better Auth is built outside the Nest container. Better Auth already handles the verification and reset tokens, so reusing its built in flows avoids reimplementing security sensitive token logic.

Fire and forget is the deliberate tradeoff: stability of the user facing actions over guaranteed delivery. The failures are still observable in logs, account mail can be requested again, and a durable outbox remains an honest follow up rather than an upfront cost. Plain templates keep the backend free of a UI framework and make each email a small testable function.

## References

Not included. The engineer chose no references for this spec.
