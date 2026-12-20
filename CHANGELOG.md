# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Added public health and readiness endpoints: `GET /health` returns `{"status":"ok"}` while the process runs, and `GET /ready` checks the database, returning 503 with a fixed body when it is unreachable. Both stay anonymous and skip Arcjet, so a monitor is never rate limited. (see spec 0008)
- Added structured request logs and error tracking through NestJS Observe. Every request now logs one line with method, path, status, duration, request id, and user id when known, and every unexpected server error is reported with the same request context. An inbound `x-request-id` is reused, otherwise one is generated, and the request and its errors share that id. With no `OBSERVE_APP_KEY` the app still runs locally and logs to the console; in production a missing key stops startup. (see spec 0007)
- Added account and event emails through one mail service. People now get a verification email when they sign up, can request a password reset, get a confirmation when they join an event and when they submit a project, and get a results email with their rank when results are published. Admins are told about each new submission and when an event fills up. Mail is sent from one shared sender and is logged to the console in development when no provider key is set; a failed send never fails the request, and production refuses to start without the provider key. (see spec 0006)
- Guarded the participant join flow with capacity and date limits: each hackathon now has a minimum (default 40) and maximum (default 100) participant count, a full event refuses joins with a clear message and stays within the maximum even when two people race for the last seat, participants can leave before the event starts unless they already submitted a project and can rejoin while there is room, and admins can list who has joined. (see spec 0005)
- Created the first admin with one documented command, `pnpm db:seed`, and added `PATCH /user/:id/role` so admins can promote or demote users safely. An admin cannot change their own role, the last remaining admin cannot be demoted even when two admins demote each other at once, and a demoted admin's sessions are revoked. Signed in users can read their own profile at `GET /user/me`. (see spec 0004)
- Published results and standings for a hackathon. After scoring is locked the author can preview and publish the final order, and participants can then see their own rank and the top winners. Results stay hidden until publish. (see spec 0003)

### Changed
- Added a CORS allowlist from `CORS_ORIGINS` with credentials on, so approved browser origins work with Better Auth cookies and other origins are refused. Outside production, an unset value still allows `http://localhost:5173` and `http://localhost:3000`. (see spec 0008)
- Every response now carries the helmet default security headers, `x-powered-by` is removed, and Strict Transport Security is set only in production. (see spec 0008)
- Error responses now use the project wrapper shape with `statusCode`, `message`, `data`, and `requestId`. Routes under `/api/auth` keep Better Auth's own shape, 4xx errors stay client friendly and are not sent to the tracker, and 5xx responses return a generic message that exposes only the request id.

### Security
- Production startup now validates the environment before the app loads. It refuses to start when any required value is missing or empty, listing the names only, and it refuses to start unless `ARCJET_MODE=LIVE`, so a misconfigured or dry run deploy cannot serve traffic. (see spec 0008)
- Logs and error reports are redacted before they leave the process. Sensitive keys such as `authorization`, `cookie`, `password`, `secret`, and `token` are masked deeply, and email addresses, bearer and basic tokens, and JWTs are scrubbed wherever they appear in a string. Lint now fails any `console` call in `src/`, so all logging goes through the one logger. (see spec 0007)
