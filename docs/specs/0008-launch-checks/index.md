# 0008. Launch checks

**Date**: 2026-12-04
**Status**: In Progress

## Summary

This closes the gaps between a working API and a safe public one before the event. In production the server refuses to start when a required setting is missing or Arcjet is still in dry run, it only answers browsers from approved origins, it sets standard security headers, and it exposes a simple health and readiness check. Outside production the app stays lenient so local work is unchanged.

## Requirements

**User stories**:
- As an operator, I want startup to fail loudly when production is misconfigured, so a broken deploy never serves traffic.
- As an operator, I want Arcjet enforced in production, so dry run logging cannot ship by accident.
- As a browser client on an approved origin, I want my origin allowed with credentials, so Better Auth sessions work, while other origins stay blocked.
- As an operator, I want health and readiness endpoints, so a load balancer or monitor can check the service without a session.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: With `NODE_ENV=production`, startup stops with a nonzero exit and one error that lists every missing required name from this set: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ARCJET_KEY`, `ARCJET_MODE`, `RESEND_API_KEY`, `MAIL_FROM`, `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET`, `CORS_ORIGINS`. The error shows names only, never values.
- **AC-2**: With `NODE_ENV=production` and `ARCJET_MODE` set to any value other than `LIVE`, startup stops with a message that names `ARCJET_MODE` and `LIVE`.
- **AC-3**: Outside production, missing required values do not stop startup; the app keeps its current lenient fallbacks.
- **AC-4**: In production `CORS_ORIGINS` is required. A request from an origin in the list receives a matching Access Control Allow Origin header with credentials allowed, and a request from any other origin receives no allow origin header. Outside production, when `CORS_ORIGINS` is unset, `http://localhost:5173` and `http://localhost:3000` are allowed.
- **AC-5**: Every response carries the helmet default security headers, `x-powered-by` is absent, and Strict Transport Security is present only when `NODE_ENV=production`.
- **AC-6**: `GET /health` returns 200 with `{"status":"ok"}` while the process runs, without a session and without an Arcjet decision.
- **AC-7**: `GET /ready` returns 200 with `{"status":"ok"}` when the database answers a trivial query, and 503 with `{"status":"error","checks":{"database":"down"}}` when it does not. It never returns the raw database error, needs no session, and makes no Arcjet decision.
- **AC-8**: Every other route keeps its current Arcjet and auth behavior; only `/health` and `/ready` are skipped.
- **AC-9**: Startup validation runs before any module reads `process.env`, so Arcjet, Observe, Prisma, and mail never see a half loaded environment.

## Decision

**Chosen option**: A production strict startup config module, plus CORS, helmet, and health endpoints that stay public and skip Arcjet.

The app validates the environment once at the very start of `main.ts`, before other modules load. In production it requires the full set of values, refuses `ARCJET_MODE` other than `LIVE`, and throws one error that lists missing names only. CORS reads an allowlist from `CORS_ORIGINS` with credentials on, and helmet sets standard headers with HSTS limited to production. A new health module serves `GET /health` and `GET /ready`, both anonymous, both skipped by Arcjet through a small decorator that the global guard honors.

## Feature design

**Data model sketch**: None. This feature adds no tables or columns.

**State transitions** (if applicable):
- Startup: `validating` then either `ready` or `exit nonzero`.
- Readiness: `ok` when the database answers, `down` when the query fails.

**API surface**:

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `/health` | GET | none | `{"status":"ok"}` | anonymous, no Arcjet | none, always 200 |
| `/ready` | GET | none | `{"status":"ok"}` or `{"status":"error","checks":{"database":"down"}}` | anonymous, no Arcjet | 503 when the database query fails |

**Value sourcing**:

| Action | Value produced or displayed | Source |
|---|---|---|
| Startup validation | Required variable names | `process.env` keys, from the fixed required set |
| Startup validation | Missing names error text | The names of failed `class-validator` properties, never values |
| Arcjet mode check | Production or not | `NODE_ENV` |
| Arcjet mode check | Enforced mode | `ARCJET_MODE` |
| CORS | Allowed origins | `CORS_ORIGINS` split on commas, or the localhost fallback outside production |
| Security headers | HSTS on or off | `NODE_ENV` |
| `/health` | `status` | Constant `"ok"` while the controller runs |
| `/ready` | `status` | Result of a Prisma `SELECT 1` query |
| `/ready` | `checks.database` | The same query result, `"down"` on failure |
| Guard skip | Which routes skip Arcjet | `@SkipArcjet()` metadata on the health controller |

**Key invariants**:
- Validation runs once, before any other module evaluates `process.env`.
- No secret value is ever logged or placed in an error thrown at startup.
- The health endpoints never require a session and never make an Arcjet decision.
- HSTS appears only in production.
- A missing or unsafe production setting always exits the process.

**Security model**:
- `/health` and `/ready` are public and unguarded (anonymous, Arcjet skipped).
- Every other route keeps its existing authentication and Arcjet rules.
- CORS allows only listed origins and allows credentials for Better Auth cookies.
- Helmet sets the standard header set and removes `x-powered-by`; HSTS is production only.
- Startup errors and logs list variable names, never values.

**Configuration required**:
- `CORS_ORIGINS`: comma separated browser origins allowed with credentials. Required in production; unset falls back to localhost outside production.
- `ARCJET_MODE`: existing value, now required to be `LIVE` in production.
- Production required set: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ARCJET_KEY`, `ARCJET_MODE`, `RESEND_API_KEY`, `MAIL_FROM`, `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET`, `CORS_ORIGINS`.

**Critical test scenarios** (each maps to an acceptance criterion):
- Happy path: boot with a full production environment, then `GET /health` and `GET /ready` both return 200, verifies **AC-6** and **AC-7**.
- Failure case: boot with `NODE_ENV=production` and one value removed, the process exits with a message listing that name and no value, verifies **AC-1**.
- Failure case: boot with `NODE_ENV=production` and `ARCJET_MODE=DRY_RUN`, the process exits with a message naming `ARCJET_MODE` and `LIVE`, verifies **AC-2**.
- Failure case: `GET /ready` with the database unreachable returns 503 with the fixed body and no raw error, verifies **AC-7**.
- Auth and guard: `GET /health` and `GET /ready` succeed with no session and are not rate limited, while a normal route still hits Arcjet, verifies **AC-6**, **AC-8**.
- Header and CORS: a response carries helmet headers and no `x-powered-by`, an approved origin is allowed with credentials, an unapproved origin is not, verifies **AC-4**, **AC-5**.

## Build plan

Tracer Bullet: stand up the smallest real end to end thread first (validation wired into startup), then add each launch check onto that thread, then prove the whole path.

1. Add the config module under `src/lib/config` with a `class-validator` environment schema and production strict checks. Import it first in `main.ts` (after `dotenv/config`) so it runs before other modules. Outside production it skips the required set. It throws one error listing missing names only. satisfies **AC-1**, **AC-3**, **AC-9**.
2. Enforce `ARCJET_MODE=LIVE` in the same config check when `NODE_ENV=production`, leaving the existing Arcjet rule builder unchanged. satisfies **AC-2**.
3. Install `helmet` and register it in `main.ts` with default headers, HSTS only in production, and `x-powered-by` removed. satisfies **AC-5**.
4. Enable CORS in `main.ts` from `CORS_ORIGINS` (comma split, credentials on) with the localhost fallback outside production. satisfies **AC-4**.
5. Build the health module (`src/module/health`) with `GET /health` (constant ok) and `GET /ready` (Prisma `SELECT 1`, 200 or 503 with the fixed body, short timeout). Mark it `@AllowAnonymous()`. satisfies **AC-6**, **AC-7**.
6. Add a `@SkipArcjet()` decorator and a global guard that extends `ArcjetGuard` and honors the metadata, then register that guard as `APP_GUARD`. Apply the decorator to the health controller. satisfies **AC-8**.
7. Update `.env.example` with `CORS_ORIGINS` and production notes, and record the Arcjet dry run review step in the project docs. satisfies **AC-1**, **AC-2**.
8. Smoke pass: boot without required values in production mode, boot with them, boot with `DRY_RUN`, curl `/health` and `/ready` with the database up and down, check headers and a CORS preflight, and confirm a normal route still hits Arcjet. satisfies **AC-1** through **AC-9**.

## Consequences

**Positive**:
- A misconfigured production deploy fails at boot instead of serving broken traffic.
- Arcjet cannot ship in dry run by accident.
- Browsers get a clear, credential safe CORS boundary.
- Monitors can check liveness and readiness without a session.
- Security headers arrive with no per route work.

**Negative / tradeoffs**:
- Production now needs every listed value, including mail and Observe, so a deploy that intentionally skips mail will fail.
- Requiring `LIVE` means a first production deploy cannot log only, so the dry run review must happen on a staging environment or in a pre production window.
- The global guard becomes a project specific subclass, one more file to understand.
- Adding `helmet` is a new dependency.

**Neutral**:
- The health endpoints are a new module and a new public surface.
- `.env.example` grows, and local dev gains an optional `CORS_ORIGINS`.
- The existing Arcjet rule builder stays as is; only the mode check is new.

## Follow-up

- [ ] Review the Arcjet dry run decisions in the Arcjet console before the first production deploy, then set `ARCJET_MODE=LIVE`.
- [ ] Consider trusting a proxy (`X-Forwarded-For`) so Arcjet and rate limits see the real client IP behind a load balancer. Out of scope here.
- [ ] Consider a request body size limit as a cheap abuse guard. Out of scope here.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).
