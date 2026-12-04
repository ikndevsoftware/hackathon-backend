# 0007. Adopt structured logging and error tracking with NestJS Observe

**Date**: 2026-12-03
**Status**: Accepted

## Summary

Every request gets one structured log line and every unexpected server error goes to a tracker, both through NestJS Observe. Logging stops being ad hoc `console` calls and becomes one Nest `Logger` pattern with object payloads passed through `redact()`. Secrets and personal data are stripped before they reach logs or the tracker, and the behaviour is covered by a test.

## Requirements

**User stories**:
- As an organizer, I want failures on event day to be traceable to a request and a user, so I can diagnose quickly.
- As an engineer, I want one logging convention and one error shape, so I stop guessing at each module.
- As a security owner, I want secrets and personal data kept out of logs and reports, so a report does not become a leak.

**Acceptance criteria**:
- **AC-1**: Every request emits one structured log line with method, path, status, duration, request id, and user id when known.
- **AC-2**: Every 5xx response and every uncaught exception reaches Observe with request context (method, path, status, request id, user id when known).
- **AC-3**: Error responses use the project wrapper shape with `statusCode`, `message`, `data`, and `requestId`; routes under `/api/auth` keep Better Auth's own error shape; 4xx validation and auth errors stay client friendly and are not sent to the tracker; 5xx client messages stay generic with only `requestId` exposed, and full detail goes to the tracker.
- **AC-4**: Secrets and personal data are redacted before they reach a log or a tracker payload. The `redact()` helper masks sensitive keys deeply (matching `authorization`, `cookie`, `set-cookie`, `password`, `secret`, `token`, `apiKey`, `credential`, `session`, ignoring case and separators) and also scrubs email addresses, bearer and basic tokens, and JWTs wherever they appear inside a string. A test proves `authorization`, `cookie`, `password`, `token`, and email values are absent from emitted output.
- **AC-5**: An inbound `x-request-id` is honored and reused; otherwise an id is generated. The id appears in logs and in the error body.
- **AC-6**: With no `OBSERVE_APP_KEY`, the app runs locally and logs to console, and with `NODE_ENV=production` a missing key stops startup.
- **AC-7**: No `console.*` calls remain in `src/`; all logging goes through the Nest `Logger` with object payloads, enforced by lint.
- **AC-8**: Role change, mail failure, join, submit, publish, results, and auth denial each emit a structured line carrying an `event` name and safe fields. The named events in force are `user.role_changed`, `mail.failed` (with `mailType` of `submission-confirmation`, `join-confirmation`, or `results`), `mail.console_fallback`, `hackathon.joined`, `project.submitted`, `project.published`, `results.published`, `auth.denied`, `http.client_error`, `http.request`, and `http.error`.
- **AC-9**: If Observe is slow or unavailable, requests still complete; reporting never fails a request.

## Decision

**Chosen option**: Option 1, NestJS Observe for everything.

Use NestJS Observe for request logs, error tracking, and traces. Use the Nest `Logger` with object payloads, each wrapped in `redact()`, as the single logging API so Observe can capture it. Add one global exception filter that returns the wrapper shape and reports 5xx errors. Redact secrets strictly and enforce the rules with lint and a test.

**Implementation skills**: `/nestjs-production` (logs, observability, health checks) and `/nestjs-feature` (status codes and errors), both listed in root `AGENTS.md`.

## Standard definition

**Canonical pattern**:
```ts
import { Injectable, Logger } from '@nestjs/common';
import { redact } from '../logging/log-fields.js';

@Injectable()
export class ProjectService {
  private readonly logger = new Logger(ProjectService.name);

  async publish(hackathonId: string, projectId: string, actorId: string) {
    // ... work ...
    this.logger.log(
      redact({ event: 'project.published', projectId, hackathonId, userId: actorId }),
    );
  }

  private onMailFailure(userId: string, message: string) {
    this.logger.error(
      redact({ event: 'mail.failed', mailType: 'results', userId, error: message }),
    );
  }
}
```

Every payload is wrapped in `redact()` before it is logged. That wrap is the pattern, not optional sugar.

**Pieces**:
- `src/common/logging/log-fields.ts`: the `redact()` helper (deep key masking plus value scrubbing for emails, bearer and basic tokens, and JWTs, with cycle safety), and the `resolveRequestId()` and `requestUserId()` helpers. `resolveRequestId()` reuses an inbound `x-request-id` or mints a UUID and writes it back onto the request. `requestUserId()` reads `request.user.id` or falls back to `request.session.user.id`.
- `src/common/middleware/request-log.middleware.ts`: the per request logger, built by `createRequestLogMiddleware(tracer)` and mounted in `main.ts`. It runs before routing, so it covers unmatched paths and Better Auth routes too. It writes one `http.request` line on `finish` or `close`, honors inbound `x-request-id`, attaches the user id when known, and reports a 5xx that the filter did not already report (guarded by `request.telemetryReported` so an error is never reported twice).
- `src/common/filters/all-exceptions.filter.ts`: returns `{ statusCode, message, data, requestId }`, skips `/api/auth` so Better Auth keeps its own shape, reports 5xx and uncaught errors to Observe, returns a generic message for 5xx, and leaves 4xx as client messages. 401 and 403 log as `auth.denied`, other 4xx as `http.client_error`, 5xx as `http.error`.
- `src/common/interceptors/response.interceptor.ts`: the success side of the same wrapper (`statusCode`, `message`, `data`), skipped for `/api/auth`. It is the counterpart the error shape mirrors.
- `src/lib/observe/observe.module.ts`: global module, reads `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET`, and `OBSERVE_SERVICE_ID`, runs in console mode when unset outside production, and stops startup when the key pair is unset in production. It ignores `/health` and `/ready` for HTTP capture and maps the request user id through `getUserId`.
- `src/main.ts`: creates the app with `bodyParser: false`, installs the JSON `ConsoleLogger` with a redact list, passes `instrument: ObserveInstrument`, then mounts the middleware, global filter, global interceptor, validation pipe, and shutdown hooks.

**Replaces**:
- `console.log(...)` and `console.error(...)` anywhere in `src/`.
- Hand formatted strings such as `[mail] failed type=results error=...`.
- Passing raw error objects or headers into a log without redaction.

**Enforcement**:
- `no-console` set to error for `src/` in `.oxlintrc.json`, so a stray `console` fails lint.
- A redaction test asserts the forbidden fields never appear in emitted payloads.
- The global filter and interceptor live in `src/common/`, per the project convention that shared cross cutting code goes there.

**Rollout**:
Single migration change now. Replace the existing `console` and `Logger` calls in `mail.transport.ts`, `project.service.ts`, `hackathon.service.ts`, `results.service.ts`, and `user.service.ts`, then enforce going forward.

**Exceptions**:
None. Even local development logs through the Nest `Logger`, which prints to console when Observe is disabled, so no direct `console` call is needed.

## Configuration required

- `OBSERVE_APP_KEY`: Observe project key, required in production.
- `OBSERVE_APP_SECRET`: Observe project secret, required in production.
- `OBSERVE_SERVICE_ID`: optional, defaults to `hackathon-api`.
- `LOG_LEVEL`: optional. `debug` turns on debug lines in production; the default is info in production and debug locally.

## Security model

Unauthenticated requests are only logged at metadata level. Logged safe fields are method, path, status, duration, request id, user id, and an event name. Never log request or response bodies, cookies, `authorization`, `set-cookie`, `x-api-key`, passwords, tokens, or email addresses. User id is acceptable; email address is not. `redact()` enforces this in two layers: sensitive keys are masked by name, and email addresses, bearer and basic tokens, and JWTs are masked by value wherever they appear in a string.

## Critical test scenarios

- Happy path: a signed in request emits one structured line with request id and user id, verifies **AC-1**, **AC-5**.
- Failure: a thrown error returns the wrapper shape with a request id and reaches the tracker, verifies **AC-2**, **AC-3**, **AC-5**.
- Auth route: an error under `/api/auth` keeps Better Auth's own shape and is not wrapped, verifies **AC-3**.
- Redaction: a request carrying `authorization`, `cookie`, and an email never shows those values in output, verifies **AC-4**.
- Config: production boot without `OBSERVE_APP_KEY` fails, local boot without it runs, verifies **AC-6**.
- Lint: a `console.log` in `src/` fails lint, verifies **AC-7**.
- Tracker outage: a simulated Observe failure still returns a successful response, verifies **AC-9**.

## Consequences

**Positive**:
- Request context exists for every log and error.
- One error shape for clients.
- Secrets and personal data are kept out of logs and reports.

**Negative / tradeoffs**:
- A hosted vendor enters the stack, and logs leave the process.
- Observe's free tier is sufficient now but has a ceiling.
- Strict redaction adds a small helper every log call must use.

**Neutral**:
- Adds three small files under `src/common/` and one under `src/lib/observe/`.
- The global filter changes error bodies from Nest's default to the project wrapper, which existing clients should expect.

## Follow-up

- [ ] Confirm the current Observe free tier limits and setup command at implementation time, since this space moves fast.
