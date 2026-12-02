# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Added account and event emails through one mail service. People now get a verification email when they sign up, can request a password reset, get a confirmation when they join an event and when they submit a project, and get a results email with their rank when results are published. Admins are told about each new submission and when an event fills up. Mail is sent from one shared sender and is logged to the console in development when no provider key is set; a failed send never fails the request, and production refuses to start without the provider key. (see spec 0006)
- Guarded the participant join flow with capacity and date limits: each hackathon now has a minimum (default 40) and maximum (default 100) participant count, a full event refuses joins with a clear message and stays within the maximum even when two people race for the last seat, participants can leave before the event starts unless they already submitted a project and can rejoin while there is room, and admins can list who has joined. (see spec 0005)
- Created the first admin with one documented command, `pnpm db:seed`, and added `PATCH /user/:id/role` so admins can promote or demote users safely. An admin cannot change their own role, the last remaining admin cannot be demoted even when two admins demote each other at once, and a demoted admin's sessions are revoked. Signed in users can read their own profile at `GET /user/me`. (see spec 0004)
- Published results and standings for a hackathon. After scoring is locked the author can preview and publish the final order, and participants can then see their own rank and the top winners. Results stay hidden until publish. (see spec 0003)
