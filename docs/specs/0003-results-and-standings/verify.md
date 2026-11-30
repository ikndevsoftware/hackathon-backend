# Verify: results and standings · spec 0003 · updated 2026-11-30

_Steps derived from spec 0003 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

Setup: sign in as an `ADMIN` author. Have a second `ADMIN` who is not the author, a joined `PARTICIPANT` with a published project, a joined `PARTICIPANT` with no project, a draft project, and an assigned judge who did not join. All signed in as needed.

## API / manual

- [x] Lock scoring, then `POST /hackathon/:hackathonId/publish-results`, then `GET /hackathon/:hackathonId/standings` as the author returns ranked rows with `rank`, `projectId`, `title`, `ownerName`, `total`, `incomplete` → AC-1, AC-3, AC-7
- [x] The standings route works both before and after publish → AC-1
- [x] `GET /hackathon/:hackathonId/standings` as the non author admin returns 403; on a missing hackathon id returns 404 → AC-1
- [x] Equal totals share a rank and the next distinct total takes the following position (for example 1, 1, 3) → AC-2
- [x] A project with a null total is listed after every ranked project, ordered by title then id, with `rank` null, `total` null, `incomplete` true → AC-2
- [x] `POST /hackathon/:hackathonId/publish-results` before `scoringLockedAt` is set returns 409 and does not publish → AC-3
- [x] `POST .../publish-results` twice leaves one `resultsPublishedAt`, returns success both times, and the timestamp is unchanged → AC-3, AC-10
- [x] `POST .../publish-results` as a non author returns 403; on a missing hackathon id returns 404 → AC-3
- [x] Publishing an event with zero published projects yields empty standings and empty winners → AC-3, AC-6
- [x] `GET /hackathon/:hackathonId/results` as a joined participant returns `own` plus `winners` → AC-4, AC-5, AC-6
- [x] `GET .../results` before publish returns 409 → AC-4
- [x] `GET .../results` as a signed in non participant (including an assigned judge who did not join) returns 403; on a missing hackathon id returns 404 → AC-4
- [x] A joined participant with no project gets `own` null and the winners list still returned → AC-5
- [x] A participant with a project gets `own` with `rank`, `projectId`, `title`, `total`, `incomplete`, matching that project's standings row → AC-5
- [x] Only `PUBLISHED` projects are ranked; a draft never appears in standings or winners → AC-6
- [x] The winners list holds the top three ranks; a tie at the boundary includes every tied project, and fewer than three ranks yields a shorter list → AC-6
- [x] A project with a null total never appears in winners → AC-6
- [x] Each winner shows `rank`, `projectId`, `title`, `ownerName`, `total` → AC-6
- [x] A project total matches `GET .../projects/:projectId/scores` `total` for the same project (shared 0002 math) → AC-7
- [x] A judge missing one criterion makes the project `incomplete` true; with no judge holding a full set, `total` and `rank` are null and the row sorts last by title → AC-7
- [x] Publish response message is exactly `Results published successfully`; read routes use `Success`; every response keeps `{ statusCode, message, data }` → AC-8
- [x] Service errors use the default Nest body with a plain string message → AC-8
- [x] Any route without a session returns 401 → AC-9
- [x] `DELETE` or `PATCH` on any results route returns 404, since no unpublish or unlock route exists → AC-11

## Value source checks

- [x] Author identity from `Hackathon.authorId` vs `session.user.id`: a different admin gets 403 on publish and standings → AC-1, AC-3
- [x] Participant identity from `HackathonParticipant`: a signed in non joined user gets 403 on results → AC-4
- [x] Visibility gate from `Hackathon.resultsPublishedAt`: results hidden until publish, then readable → AC-4
- [x] Publish moment from `new Date()` written once: a second publish leaves it unchanged → AC-3, AC-10
- [x] Ranked rows from `Project` where `status` is `PUBLISHED`: a draft is absent → AC-6
- [x] Owner name from `Project.user.name`: matches the project owner → AC-1
- [x] `own` matched to the caller's own standings row → AC-5
- [x] Winners from the top three ranks with boundary ties included → AC-6

## Acceptance-criteria coverage

- AC-1 covered by standings success, before and after publish, non author 403, missing 404, owner name, ordering steps
- AC-2 covered by tie ranking and null total ordering steps
- AC-3 covered by publish gate, double publish, non author 403, missing 404, empty event steps
- AC-4 covered by participant results, before publish 409, non participant 403, missing 404 steps
- AC-5 covered by no project own null and own matches standings row steps
- AC-6 covered by published only, winners boundary, null never winner, winner shape steps
- AC-7 covered by total match with judging scores and incomplete steps
- AC-8 covered by wrapper, messages, and error body steps
- AC-9 covered by no session 401 step
- AC-10 covered by double publish leaving one timestamp step
- AC-11 covered by delete or patch returns 404 step
