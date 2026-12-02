# Hackathon backend, unreleased

_Released 2026-11-30 (no version tag yet)_

This is the first working loop for running a hackathon: participants submit projects, judges score them, and organizers publish the final results that participants can see.

## Highlights

- **Project submissions**: after joining an event, you can submit one project with a title, description, repo link, and optional demo link, then publish it when you are ready.
- **Judging and scoring**: organizers set weighted criteria and assign judges. Judges score every project, and each project shows a weighted total.
- **Results and standings**: organizers preview the final order, then publish it. Once results are live, participants see their own rank and the top three winners.

## Improvements

- Results stay hidden until an organizer publishes them, so judging stays independent.
- Tied projects share a rank, and the next distinct score takes the position after the tie.
- Projects that are not fully judged are listed last with no rank, so an incomplete score is visible rather than hidden.

## Fixes

None.

## Upgrade notes

Run the database migrations before starting the app with `pnpm db:migrate`.
