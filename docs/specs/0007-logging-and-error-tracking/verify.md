# Verify: Logging and error tracking · spec 0007 · updated 2026-12-03
_Steps derived from spec 0007 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [x] Start locally with no `NODE_ENV` and no Observe keys → the app boots, logs `Observe is disabled (enabled: false)`, and every request still prints a JSON log line → AC-6, AC-1
- [x] `curl -i -H 'x-request-id: abc-123' http://localhost:3000/` → response carries `x-request-id: abc-123`, and the log line has `method`, `path`, `status`, `durationMs`, and `requestId: abc-123` → AC-1, AC-5
- [x] `curl -i http://localhost:3000/missing` → body is `{ statusCode, message, data, requestId }` with a generated `requestId`, and the same id appears in the log → AC-3, AC-5
- [x] `curl -i http://localhost:3000/api/auth/nope` → Better Auth's own response shape, not the project wrapper → AC-3
- [x] Sign in, then call a protected route → the request log line includes the signed in `userId` → AC-1
- [x] Call a protected route without a session → 401 in the wrapper shape, and an `auth.denied` log line with `method`, `path`, `status`, `requestId` → AC-3, AC-8
- [x] Join a hackathon, publish a project, change a role, publish results → structured lines named `hackathon.joined`, `project.published`, `user.role_changed`, `results.published` → AC-8
- [x] Force a mail failure → one `mail.failed` line with `mailType`, `userId`, `error`, and no email address → AC-4, AC-8
- [x] Send a request carrying `Authorization`, `Cookie`, and an email body → neither the log line nor any output contains those values → AC-4
- [ ] Force a 5xx (for example, make the database unreachable) with Observe linked → the client gets a generic message plus `requestId`, and the error with request context reaches Observe → AC-2, AC-3
- [x] Point Observe at an unreachable endpoint (or bogus keys) and force a 5xx → the request still completes → AC-9

## Commands

- [x] `pnpm test` → `log-fields.spec.ts` passes, proving `authorization`, `cookie`, `password`, `token`, and email values are absent from redacted output → AC-4
- [x] Add `console.log('probe')` anywhere under `src/` and run `pnpm lint` → lint fails with `no-console` → AC-7
- [x] `NODE_ENV=production node dist/main.js` with no `OBSERVE_APP_KEY` / `OBSERVE_APP_SECRET` → startup throws and exits → AC-6
- [x] `pnpm build` → clean build → AC-1 through AC-9 compile

## Acceptance-criteria coverage

- AC-1 covered by the request log step and the signed in user id step
- AC-2 covered by the forced 5xx step
- AC-3 covered by the 404 wrapper, auth route, auth denial, and forced 5xx steps
- AC-4 covered by the redaction request step and the `pnpm test` step
- AC-5 covered by the inbound request id step and the 404 wrapper step
- AC-6 covered by the local boot step and the production boot command
- AC-7 covered by the `console.log` lint step
- AC-8 covered by the event steps and the mail failure step
- AC-9 covered by the tracker outage step
