# Launch checks: rationale

## Context

The API works and the core event loop is built, but it is still shaped like a development service. Configuration is read greedily from `process.env` at module load with no validation, so a missing value surfaces as a confusing runtime failure instead of a clear boot error. Arcjet defaults to `DRY_RUN`, which logs denials but blocks nothing, so a launch could ship without protection. There is no CORS policy, no security header policy, and no health surface for a load balancer.

The launch event is the deadline that makes these gaps real. Once real participants sign in, submit, and are scored, a misconfigured deploy, an unprotected API, or a monitor that cannot tell a live process from a ready one turns into visible downtime. These are small changes individually, but together they are the difference between a demo and a service.

There is no schema work here. The feature is entirely startup configuration, HTTP middleware, and two read endpoints.

## Options considered

### Environment validation

**Option 1: A config module with `class-validator` (chosen).** One small module validates `process.env` against a typed class at startup, using a dependency the project already has. It throws a single error listing the failing names.

**Pros**: no new dependency, matches the existing validation tool, one obvious place for the environment contract.
**Cons**: `class-validator` is built for request DTOs, so the env schema is a slight repurpose; property names must mirror the env names exactly.

**Option 2: `@nestjs/config` with a validate function.** The official Nest package owns config loading and exposes a typed `ConfigService`.

**Pros**: idiomatic NestJS, familiar to most Nest developers, easy to inject config.
**Cons**: one more package, and it encourages threading `ConfigService` through services that already read `process.env`; a larger refactor than the launch needs.

**Option 3: A `zod` schema.** Concise typed parsing with strong error messages.

**Pros**: excellent runtime types and messages.
**Cons**: adds a second validation library next to `class-validator`, splitting the project's validation style.

### Arcjet enforcement in production

**Option 1: Require `LIVE` in production (chosen).** Production startup fails unless `ARCJET_MODE=LIVE`.

**Pros**: a launch cannot ship still logging only; the failure is immediate and loud.
**Cons**: the first production boot must be already live, so the dry run review has to happen on staging or before the cutover.

**Option 2: Default to `LIVE` in production.** Unset means live, an explicit `DRY_RUN` still overrides.

**Pros**: good default with less friction.
**Cons**: a forgotten or stale `DRY_RUN` in the environment still ships unprotected.

**Option 3: Keep the toggle, document the review.** No startup enforcement.

**Pros**: zero code change.
**Cons**: relies on a human remembering, which is exactly the launch failure this feature exists to prevent.

### CORS

**Option 1: Environment allowlist with credentials (chosen).** `CORS_ORIGINS` lists allowed origins, credentials on for Better Auth cookies.

**Pros**: works with cookie sessions, blocks unknown origins, one config value per environment.
**Cons**: production must set the value or the app will not start.

**Option 2: Environment allowlist without credentials.** Same list, credentials off.

**Pros**: slightly smaller attack surface.
**Cons**: breaks Better Auth cookie sessions from a browser client.

**Option 3: Allow all origins.** Any origin allowed.

**Pros**: nothing to configure.
**Cons**: unsafe once cookies and private data are involved.

### Security headers

**Option 1: Helmet defaults (chosen).** Add `helmet`, default headers, HSTS only in production.

**Pros**: battle tested defaults, one line, removes `x-powered-by` automatically.
**Cons**: a new dependency and a default Content Security Policy that may need tuning later.

**Option 2: Hand rolled fixed headers.** Set the small known header set in middleware.

**Pros**: no dependency, full control.
**Cons**: easy to miss a header or get a value wrong, and no upstream maintenance.

**Option 3: Helmet with a tuned Content Security Policy.** Defaults plus a custom CSP.

**Pros**: tighter policy.
**Cons**: a JSON API does not render HTML, so a tuned CSP buys little and adds maintenance now.

### Health surface and access

**Option 1: Liveness plus readiness, public and unguarded (chosen).** `/health` reports the process, `/ready` checks the database, both anonymous and skipped by Arcjet.

**Pros**: a monitor gets an accurate signal and is never rate limited or blocked; the two concerns stay separate.
**Cons**: two public routes and a small guard change.

**Option 2: A single readiness endpoint.** `/health` checks the database.

**Pros**: one route.
**Cons**: a load balancer restarting on a transient database blip cannot tell a live process from a ready one.

**Option 3: Public but Arcjet protected.** No session, but Arcjet still applies.

**Pros**: keeps a single guard path.
**Cons**: a busy monitor can hit the rate limit and mark a healthy service down.

### Startup error detail

**Option 1: Missing names only (chosen).** List the failing variable names, never values.

**Pros**: actionable and safe; no secret leaks into logs.
**Cons**: less guidance about why a value was rejected.

**Option 2: Names plus the environment.** Say each name is required in production.

**Pros**: a little more context.
**Cons**: more text for the same fix.

**Option 3: Full validator output.** Show class-validator details per field.

**Pros**: maximum detail.
**Cons**: noisier, and the detail rarely changes the fix.

## Rationale

The project is small and already leans on `class-validator`, `dotenv`, and NestJS modules. A dedicated config module with the existing validator keeps the launch change small, gives one clear contract, and avoids a second validation library or a broad `ConfigService` refactor. Requiring the full production set, including mail and Observe, matches the scope intent that production never starts half configured.

Arcjet set to `LIVE` by requirement is the honest choice for a launch check. The dry run phase exists to gather real decisions, so the review belongs on staging or just before cutover, not as a silent default in production. Helmet defaults give a proven header baseline for almost no code, and the public unguarded health routes keep a monitor from being mistaken for an attacker by the rate limiter. The one cost is a small project specific guard subclass, which is a fair price for an accurate readiness signal.
