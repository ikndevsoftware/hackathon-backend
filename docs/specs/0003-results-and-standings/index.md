# 0003. Publish final results and standings

**Date**: 2026-11-30
**Status**: In Progress

## Summary

This feature lets the hackathon author publish the final order once scoring is locked, so participants can see where they placed and who won. Before publish the standings are visible only to the author as a preview, and participants see nothing. The order is derived live from the scores that spec 0002 already stores, and a single new timestamp on the hackathon marks that results went live. Published results never change, because scoring stays locked and there is no unpublish.

## Requirements

**User stories**:

- As a hackathon author, I want to preview the computed standings so that I can check the order before I make it public.
- As a hackathon author, I want to publish results once judging is locked so that participants can see the final outcome.
- As a participant, I want to see my rank and the top winners after publish so that I know how I did.
- As a participant, I want results hidden until they are published so that judging stays independent.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: The author reads `GET /hackathon/:hackathonId/standings` and gets every published project for that hackathon, ordered by total descending, then project title ascending, then project id ascending. Each row shows `rank`, `projectId`, `title`, `ownerName`, `total`, and `incomplete`. The route works before and after publish. A caller who is not the author gets 403. A missing hackathon returns 404.
- **AC-2**: Standings use competition ranking over the project total. Equal totals share a rank and the next distinct total takes the position after them (for example 1, 1, 3). A project whose total is null because it is incomplete is listed after every ranked project, ordered by title then id, and shows `rank` null, `total` null, and `incomplete` true.
- **AC-3**: The author publishes with `POST /hackathon/:hackathonId/publish-results`. Publishing requires `Hackathon.scoringLockedAt` to be set, otherwise it returns 409 with a clear message and does not publish. The first publish sets `resultsPublishedAt` once with a conditional update. A second publish skips the precondition, leaves the timestamp unchanged, and returns success. A caller who is not the author gets 403. A missing hackathon returns 404. Publishing when zero published projects exist is allowed and yields empty standings.
- **AC-4**: A participant reads `GET /hackathon/:hackathonId/results` and gets their own entry plus the winners. The caller must be a `HackathonParticipant` of that hackathon, otherwise 403. A caller who joined has access even if they never submitted. If `resultsPublishedAt` is null the route returns 409. A missing hackathon returns 404.
- **AC-5**: A participant with no project gets `own` set to null and the winners list still returned. A participant with a project gets `own` with `rank`, `projectId`, `title`, `total`, and `incomplete`, matching that project's row in the standings.
- **AC-6**: Only projects with status `PUBLISHED` for the hackathon are ranked. Drafts never appear. The winners list holds the top three ranks, so it has fewer entries when fewer ranks exist and can hold more than three projects when a tie reaches the boundary. A project with a null total is never a winner. Each winner shows `rank`, `projectId`, `title`, `ownerName`, and `total`.
- **AC-7**: A project total is the average of the weighted scores of the judges with a full score set, rounded to two decimal places, using exactly the computation in spec 0002 AC-12. It is computed on read and never stored. A project is incomplete when any judge in the frozen judge list lacks a full set for it.
- **AC-8**: Every result response uses the existing wrapper of `{ statusCode, message, data }`. Publish returns the fixed message `Results published successfully`; read routes use the default message. Validation failures use the existing error array under `message`, and service errors use the default Nest body with a plain string message.
- **AC-9**: Every route in this feature requires a session. A request without one is rejected by `AuthGuard`, matching the existing routes.
- **AC-10**: Two simultaneous publish requests create exactly one publish timestamp and both return success. The conditional update where `resultsPublishedAt` is null guarantees this, mirroring the scoring lock in 0002.
- **AC-11**: There is no route to unpublish results or unlock scoring. Once `resultsPublishedAt` is set, the standings stay the same for as long as the locked scores are unchanged. A delete or patch on the results routes returns 404 because no such route exists.

## Decision

**Chosen option**: Option 1: Store a publish timestamp and compute standings on read

A `resultsPublishedAt` timestamp on `Hackathon` marks that results went live, and standings derive live from published projects and their locked scores using the exact 0002 total.

**Implementation skills**: `prisma-client-api` (`.agents/skills/prisma-client-api/`)

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Feature design

**Data model sketch**:

Changed model:

| Model | Change | Notes |
|---|---|---|
| `Hackathon` | add `resultsPublishedAt DateTime?` | null means results are not published. A timestamp means published and is the single source of truth for visibility. Set once. |

No new tables. Standings derive from existing rows: `Project` where `status` is `PUBLISHED` and `hackathonId` matches, `Score` rows for those projects, `Criterion` for weights, and `HackathonJudge` for the frozen judge list. The total and `incomplete` flag come from the same math as spec 0002 AC-12.

The pure total and incomplete computation is extracted from `JudgingService` into one shared helper that both the judging reads and the new results reads import, so the two can never disagree.

**State transitions**:

```text
Results: not published -> published (final)
         Gate: scoring must be locked first
         No reverse transition, no unlock
```

**API surface**:

All routes are nested under the hackathon and require a session. Author means `Hackathon.authorId` matches `session.user.id`.

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `/hackathon/:hackathonId/publish-results` | POST | none | hackathon with `resultsPublishedAt` | author | 403 not author, 404 hackathon, 409 scoring not locked |
| `/hackathon/:hackathonId/standings` | GET | none | ranked rows with rank, projectId, title, ownerName, total, incomplete | author | 403 not author, 404 hackathon |
| `/hackathon/:hackathonId/results` | GET | none | own entry or null, plus winners | participant of this hackathon | 403 not a participant, 404 hackathon, 409 not published |

**Value sourcing**:

| Action | Value produced or displayed | Source |
|---|---|---|
| every route | hackathon not found | `Hackathon` row for the path id, checked first |
| standings and publish | author identity | `Hackathon.authorId` compared with `session.user.id` |
| participant results | participant identity | `HackathonParticipant` row for `(hackathonId, session.user.id)` |
| participant results | visibility gate | `Hackathon.resultsPublishedAt` not null |
| publish | publish moment | `new Date()` written once by conditional update where `resultsPublishedAt` is null |
| publish | lock precondition | `Hackathon.scoringLockedAt` compared with null |
| standings | ranked rows | `Project` where `hackathonId` matches and `status` is `PUBLISHED` |
| standings | project total | derived from `Score.value` and `Criterion.weight` through the shared 0002 helper, rounded to two decimals |
| standings | incomplete flag | count of judges with a full set from `HackathonJudge` compared with the judge count |
| standings | rank | competition rank over total descending, with ties sharing a rank, from the derived totals |
| standings | ordering | total descending, then `Project.title` ascending, then `Project.id` ascending; null totals last |
| standings | owner name | `Project.user.name` |
| participant results | own entry | the caller's `Project` for the hackathon, matched by `(hackathonId, session.user.id)` |
| participant results | winners | the top three ranks from the same ranked list, ties at the boundary included |

**Key invariants**:

- `resultsPublishedAt` is set once and never cleared by this feature, so published results stay fixed.
- Publishing is only possible after `scoringLockedAt` is set. The lock, in turn, already freezes the judge list and blocks new scores.
- Every ranked row is a published project of the same hackathon. Drafts are excluded.
- A total is never stored, only derived, and uses the one shared computation from 0002.
- Equal totals share a rank, and the next distinct total takes the position after the tied group.
- A project with a null total is always listed after ranked projects and is never a winner.
- At most three distinct ranks make the winners list; ties can add projects to it but never add a fourth rank.
- There is no route to unpublish or to unlock scoring.

**Security model**:

- Only the hackathon author publishes results and reads the full standings. Author routes use `AuthGuard`, `@Roles(['ADMIN'])`, and the ownership check, matching 0002.
- Only a participant of the hackathon reads the participant results, and only after publish. A signed in user who is not a participant, including an assigned judge who did not join, gets 403.
- Participating users read only their own entry plus the public winners list, never the full standings.
- Results contain project titles, owner names, and totals. They add no new personal data beyond what auth and submissions already hold, so there is no new compliance scope.
- No new environment variables or credentials are needed.

**Critical test scenarios** (each maps to an acceptance criterion):

- Happy path: the author locks scoring, publishes, a participant opens results and sees their rank plus the winners, and the author opens standings and sees the same full order, verifies **AC-1**, **AC-3**, **AC-4**, **AC-5**, **AC-6**, **AC-7**.
- Ranking: two projects with equal totals share a rank and the next takes the following position, and an incomplete project appears last with a null rank, verifies **AC-2**, **AC-7**.
- Visibility: a participant calling results before publish gets 409, and a signed in non participant gets 403 on results and on standings, verifies **AC-1**, **AC-4**, **AC-9**.
- Publish gate: publishing before scoring is locked returns 409, and publishing twice leaves one timestamp and both succeed, verifies **AC-3**, **AC-10**.
- Empty event: publishing with no published projects yields empty standings and no winners, verifies **AC-3**, **AC-6**.
- No submission: a participant who never submitted gets a null own entry and still sees the winners, verifies **AC-5**.
- Winner boundary: a tie at third place includes every tied project, and fewer than three ranks yields a shorter list, verifies **AC-6**.
- Permanence: after publish, no unpublish or unlock route exists, verifies **AC-11**.

## Build plan

Ordered as Tracer Bullet slices. The first slice stands up the thinnest real thread from the new column through a computed standings read, then publish and the participant view are added around it.

1. [x] Add `resultsPublishedAt DateTime?` to `Hackathon` and create one migration, satisfies **AC-3**.
2. [x] Extract the weighted total and incomplete computation from `JudgingService` into one shared pure helper and point the existing judging reads at it, so both features use the same math, satisfies **AC-7**.
3. [x] Add `ResultsService` with the hackathon lookup, the author check, and a standings builder that ranks published projects with the shared helper, competition ranking, and the defined ordering, satisfies **AC-1**, **AC-2**, **AC-6**, **AC-7**.
4. [x] Add `ResultsController` and `ResultsModule` with the author `GET /standings` route, apply `AuthGuard` and `@Roles(['ADMIN'])`, wire the module into `AppModule`, and confirm the author sees a ranked list end to end, satisfies **AC-1**, **AC-2**, **AC-9**.
5. [x] Add `POST /publish-results` with the scoring lock precondition, the idempotent conditional update, and the fixed message, satisfies **AC-3**, **AC-8**, **AC-10**, **AC-11**.
6. [x] Add `GET /results` for participants with the participant check, the published check, the own entry, and the top three winners with boundary ties, satisfies **AC-4**, **AC-5**, **AC-6**, **AC-8**.
7. [ ] Run a smoke pass over all three routes and the failure cases, including the wrapper, messages, empty event, no submission, and permanence, satisfies **AC-1** through **AC-11**.

## Consequences

**Positive**:

- The core loop closes: a submission becomes a score, and a score becomes a published rank.
- Only one new column and no new tables, so the change is small and reversible at the schema level.
- Reusing the shared 0002 computation means judging totals and published ranks can never disagree.
- The lock gate and the final publish make published results trustworthy.

**Negative / tradeoffs**:

- Every standings read recomputes totals from scores. At the 100 participant cap this is small, but it is not free and needs a query check before the cap grows.
- Publish is final. An author who publishes a wrong order cannot take it back or reopen scoring in this feature, so the preview before publish is the only safety net.
- Only the author can publish, which differs from the existing rule that any admin can edit any hackathon.
- Incomplete projects appear in the standings with a null rank and total, which a participant could read as a bug if the label is not clear.

**Neutral**:

- One migration adds one nullable column. Existing rows are unaffected and every hackathon starts unpublished.
- No new environment variables, services, or credentials.
- The judging module is touched once to share the helper, so the change reaches outside the new module.

## Follow-up

- [ ] This resolves the 0002 follow-up about an unlock route: results publishing is final, with no unlock. If a real need to correct published results appears, design it as its own decision.
- [ ] Add pagination to the standings list if the participant cap grows well past 100.
- [ ] Keep the total on the read path and measure it before considering a stored aggregate.
- [ ] The auth and session model and the Hackathon and HackathonParticipant tables still have no spec, as flagged in 0002. Record them before this feature's assumptions drift.
- [ ] The `prisma-client-api` skill is still not referenced in `AGENTS.md`, as flagged in 0001 and 0002. Decide whether its conventions belong in root `AGENTS.md`.
