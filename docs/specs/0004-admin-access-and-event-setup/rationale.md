# 0004. Rationale

## Context

> Premise note: this feature assumes the existing Better Auth session and role model in `src/lib/auth/` and the `Role` enum in the Prisma schema. That model shipped before the spec workflow and has no spec of its own. The assumption is recorded here, not re-decided. A follow-up can document the auth model separately if it ever needs to change.

The project already has email and password sign in, sessions, and two roles, `PARTICIPANT` and `ADMIN`. Sign up cannot set a role, and the `Roles(['ADMIN'])` guard already protects the hackathon and user admin routes. What is missing is the first admin: a fresh database has no admin, and the only way to make one today is to edit the database by hand.

The feature also needs a safe way to change roles during an event. Organizers come and go, and a role change that can demote the last admin, or that lets an admin quietly demote themselves, would lock the event out. A demoted admin should also not keep acting with an old session.

Scope row 8 is titled "Admin access and event setup". The hackathon create, read, update, and delete work already exists, so this spec covers access only: bootstrap the first admin, then manage roles. Event setup itself is the existing hackathon module.

The forces are small team, one event at a time, and a Prototype level of rigor. Boring, reuse what exists, and do not add operational surface that a small team must run at 2am.

## Options considered

### Bootstrap mechanism

**Option 1: Prisma seed script run with `pnpm db:seed`** (chosen). A `prisma/seed.ts` file run through the already installed `tsx`, wired to a package script. Reads three env values and is idempotent.
- Pros: fits the Prisma setup already in use, runs once on demand, easy to document as one command, no startup side effects.
- Cons: an operator needs database credentials and the env values, and must remember to run it.

**Option 2: Nest command that boots the app context and calls a service.** Keeps the logic inside Nest.
- Pros: business logic lives with the rest of the code.
- Cons: more setup for a one time task, and the app context is heavier than the seed needs.

**Option 3: Env driven bootstrap at startup.** Create an admin on boot when none exists.
- Pros: zero manual steps.
- Cons: startup can create an admin by accident if env leaks into a shared environment, and it slows every boot with a check.

**Option 4: Documented SQL.**
- Pros: smallest possible change.
- Cons: violates the "without touching the database by hand" goal, and the password hash must match Better Auth exactly.

### Bootstrap target

**Option 1: create a new admin from email and password** (chosen). Better Auth hashes the password, then the seed sets role and `emailVerified`.
- Pros: the first admin can sign in immediately, and the credential goes through the same code path as sign up.
- Cons: needs both an email and a password in env.

**Option 2: promote an existing user by email.**
- Pros: no new account.
- Cons: silently changes someone's role, and a fresh database has no user to promote.

**Option 3: support both.**
- Pros: flexible.
- Cons: two paths and more branching than this slice needs.

### Role change surface

**Option 1: Nest controller and service under the user module** (chosen). `PATCH /user/:id/role` with a role DTO, reusing `AuthGuard` and `Roles(['ADMIN'])`.
- Pros: matches the existing controller pattern, keeps rules testable in one service, and adds no dependency.
- Cons: the admin rules are custom code to maintain.

**Option 2: Better Auth admin plugin.** Use the plugin's built in user management.
- Pros: less custom code.
- Cons: the project already models role as a custom field with `input: false`, and adopting the plugin would rework how role is declared and checked. Larger change than the slice needs.

**Option 3: separate promote and demote endpoints.**
- Pros: explicit actions.
- Cons: two routes for one field, and the existing code style favors one update route.

### Role change audit

**Option 1: Nest logger only** (chosen).
- Pros: no schema change, and the slice 3 logging feature can carry it forward.
- Cons: no durable, queryable trail.

**Option 2: a role change audit table.**
- Pros: strongest trail.
- Cons: new table, migration, and write path for a Prototype slice with one event at a time.

### Demotion sessions

**Option 1: revoke the target's sessions on demotion** (chosen).
- Pros: admin power stops immediately, which matters when someone is removed mid event.
- Cons: the demoted user must sign in again.

**Option 2: leave sessions, rely on per request role checks.**
- Pros: no session writes.
- Cons: relies on every path re-reading the current role, and loses the immediate cutoff.

### Self change and last admin

**Option 1: block self change, protect the last admin against the concurrent race** (chosen).
- Pros: no accidental lockout, no single admin can quietly change their own access, and the system cannot reach zero admins even under a simultaneous pair of demotions.
- Cons: an admin who must change their own role needs a second admin (the intended safety property), and role changes run at `SERIALIZABLE` isolation with retry, so concurrent admin changes serialize and a losing transaction retries.

**Option 2: return `409` for a lone admin demoting self.**
- Pros: the last admin case is directly testable in one request.
- Cons: the same self change would return `403` or `409` depending on how many admins exist, and that contradicts the simple "self change is `403`" rule in AC-7.

**Option 3: block self change only, no last admin guard.**
- Pros: simpler code.
- Cons: a concurrent pair of demotions can both pass and leave zero admins. This is the case the guard exists for.

**Why Option 1.** The original AC-8 expected a single request to demote the last admin and get `409`, but that request can only be the last admin demoting themselves, which AC-7 blocks with `403`. The serial `409` was therefore unreachable (confirmed when `/check verify` ran it). The real risk the guard addresses is the concurrent race the rationale named earlier, so AC-8 is reframed around that race. Protecting it needs real serializable isolation with a bounded retry, because the database default (READ COMMITTED) lets both transactions count two admins and both commit.

## Rationale

The chosen direction follows the forces in Context. A seed script wins because it is one documented command, it has no startup side effects, and it reuses `tsx` and Better Auth, both already present. The seed creates rather than promotes because a fresh database has no user to promote, and creating through Better Auth keeps the password hash consistent with sign in. Env vars keep secrets out of code while giving a clear, checkable failure when something is missing.

The role endpoint stays in Nest with the existing guard because the project already declares `role` as a custom Better Auth field and already protects admin routes with `Roles(['ADMIN'])`. Building on that keeps one permission model instead of two. The endpoint rejects self change and the last admin demotion because those are the two ways an event loses its admins. Demotion revokes sessions because immediate cutoff is the reason to demote during an event at all.

The log line over an audit table is a deliberate deferral: the slice 3 logging feature is the right home for durable logging, and a Prototype slice should not add a migration for a trail it will redo. The negative is recorded in Consequences and carried as a follow-up.
