# 0005. Rationale

## Context

The join endpoint already exists in `src/module/hackathon/hackathon.controller.ts` and `hackathon.service.ts`. It rejects an unknown, inactive, or ended event, blocks a judge from joining, and blocks a duplicate join. It does not enforce any participant bounds, it has no leave path, and admins have no way to see the roster. The README lists these as the remaining gaps in the hackathon flow, and the scope treats them as the "join safeguards and capacity" feature.

The forces that shape this decision are the stated participant bounds (a minimum of 40 and a maximum of 100 per event), the event dates (`startDate`, `endDate`, and `isActive` already exist), and the existing submissions feature (a joined participant can already own a project). The capacity rule has to survive concurrency, because a full event that overshoots its maximum is a bad organizer experience and a data integrity problem.

The cost of not deciding is real: a launch without capacity control lets an event overfill, a launch without a leave path traps participants who change their mind, and a launch without an admin roster leaves organizers blind to who is coming.

> ⚠️ Premise note: with joining open until `endDate` but leaving allowed only before `startDate`, anyone who joins after the event starts can never withdraw. That asymmetry is what the chosen windows imply. If it matters for a real event, either close joining at `startDate` or extend leaving until `endDate`. This spec follows the windows you chose and records the asymmetry as a follow-up.

## Options considered

### Option 1: Fix in place

Add the two capacity fields to the existing `Hackathon` model, enforce capacity inside the existing join method using the transaction pattern already used for role changes, and add the leave and participants list endpoints to the existing hackathon module.

**Pros**:
- Reuses the existing controller, service, guards, and role decorators.
- Reuses the serializable transaction helper pattern from `UserService` for the atomic capacity check.
- No new dependency, no new module.

**Cons**:
- The join method grows, so it needs care to stay readable.
- The database count query runs on every join.

### Option 2: A separate membership service and module

Extract join, leave, and roster into a new `participation` module with its own service.

**Pros**:
- Clear seam if participation logic grows a lot later.

**Cons**:
- Splits closely related hackathon logic across two modules for a feature this small.
- More indirection for no current benefit.

### Option 3: Enforce capacity at the database only

Rely on a database level constraint (for example a trigger or a checked counter column) and keep the service thin.

**Pros**:
- Strongest possible guarantee, independent of application code.

**Cons**:
- Adds database specific logic that Prisma does not model, harder to test and migrate.
- A trigger is less obvious than an explicit transaction in the service.

## Rationale

The existing join flow already covers existence, activation, the end date, the judge clash, and duplicates, so the real gaps are bounds, capacity, leave, and roster. Fixing in place avoids a parallel module and reuses the controller, service, guards, and the serializable transaction helper already proven in `UserService`.

The minimum is setup validation and display only, because a lower bound cannot be enforced on an incoming join. Blocking activation or publishing on the minimum would couple this slice to the judging and results modules for little real benefit. Capacity is enforced in one serializable transaction with bounded retry because an unprotected count then insert can overshoot at exactly the moment it matters, the last seat under load. The leave path reads the project table and blocks rather than cascading, so submitted work is never destroyed silently.
