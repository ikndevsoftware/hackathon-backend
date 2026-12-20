<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

This project is a hackathon backend. It already includes email and password authentication with Better Auth, the `PARTICIPANT` and `ADMIN` roles, user lookup, hackathon create, read, update, and delete, a participant join endpoint, Arcjet protection, a global response wrapper, and clean validation errors.

## Next steps toward a full version

Work through these in order.

### 1. Finish the hackathon flow
- Add `GET /hackathon/:id/participants` so admins can see who joined.
- Add `DELETE /hackathon/:id/join` so a participant can leave before the start date.
- Add `GET /hackathon/mine` for hackathons a user authored or joined.
- Add a participant minimum and limit to the schema and enforce it on join, the min will be 40 and the max 100..
- Reject joins when the hackathon is full displaying the proper message to show the user that the hackathon is full.
- Validate that `endsAt` is after `startsAt` with a custom DTO validator.

### 2. Add the missing domain pieces
- Projects or submissions tied to a hackathon and a participant.
- Teams and team membership.
- Judging criteria, scores, and a leaderboard.
- Announcements and results.

### 3. Harden authentication and authorization
- Turn on email verification and password reset emails.
- Add an admin endpoint to change roles, and never allow self promotion.
- Add endpoint level rate limits for sign in, sign up, and password reset.
- Add OAuth providers if the product needs them.
- Seed the first admin with a script instead of a manual database edit.

### 4. Improve the API surface
- Add pagination, search, and sorting to list endpoints.
- Add DTOs and validation for route params, for example a `cuid` check on `:id`.
- Add Swagger/OpenAPI documentation.
- Add a global exception filter so error bodies match the response wrapper.
- Version the API under `/v1` before clients depend on it.

### 5. Testing and quality gates
- Write unit tests for services, especially the join rules.
- Add e2e tests that sign up, create, join, and clean up.
- Run tests and lint in continuous integration on every pull request.
- Keep the fixtures in `test/fixtures/` in sync with the DTOs.

### 6. Operations and security
- Validate environment variables at startup so a missing key fails fast.
- Apply migrations as a deploy step, and back up the database before each one.
- Move Arcjet rules to `LIVE` after reviewing the dry run results.
- Add CORS, security headers, and request logging.
- Add health checks and structured logs.
- Add tracing and error tracking with NestJS Observe.
- Containerize the app and document the deploy flow.

## Project setup

```bash
$ pnpm install
```

Copy `.env.example` to `.env` and fill in the values before you start.

## Create the first admin

A fresh database has no admin. Create one with a single documented command, no manual database edits:

```bash
$ ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=change-me-min-8-chars pnpm db:seed
```

The seed reads three environment values:

- `ADMIN_EMAIL` (required): the admin email.
- `ADMIN_PASSWORD` (required, at least 8 characters): the admin password.
- `ADMIN_NAME` (optional, default `Admin`): the admin display name.

The command is safe to run more than once. When an admin already exists it changes nothing and exits with success. When `ADMIN_EMAIL` or `ADMIN_PASSWORD` is missing, the password is too short, or the email already belongs to a non admin user, it exits with a non zero code and a clear message, and creates nothing.

Once you have an admin, use `PATCH /user/:id/role` to promote or demote other users. An admin cannot change their own role or demote the last remaining admin, and demoting an admin revokes that user's sessions.

## Compile and run the project

```bash
# development
$ pnpm run start

# watch mode
$ pnpm run start:dev

# production mode
$ pnpm run start:prod
```

## Run tests

```bash
# unit tests
$ pnpm run test

# e2e tests
$ pnpm run test:e2e

# test coverage
$ pnpm run test:cov
```

## Production settings

In production (`NODE_ENV=production`) startup validates the environment before the app loads. It stops with a nonzero exit when any of these is missing or empty:

`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ARCJET_KEY`, `ARCJET_MODE`, `RESEND_API_KEY`, `MAIL_FROM`, `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET`, `CORS_ORIGINS`.

The error lists the names only, never the values. Startup also stops unless `ARCJET_MODE=LIVE`. Before the first production deploy, review the dry run decisions in the Arcjet console, then set `ARCJET_MODE=LIVE`. Outside production none of these checks run, so local work is unchanged.

`CORS_ORIGINS` is a comma separated list of browser origins allowed with credentials. When it is unset outside production, `http://localhost:5173` and `http://localhost:3000` are allowed.

Every response carries the helmet default security headers and no `x-powered-by`. `Strict-Transport-Security` appears only in production.

Two public endpoints let a load balancer or monitor check the service without a session or an Arcjet decision:

- `GET /health` returns `{"status":"ok"}` while the process runs.
- `GET /ready` returns `{"status":"ok"}` when the database answers, or 503 with `{"status":"error","checks":{"database":"down"}}` when it does not.

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ pnpm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

To add it to this project, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
$ npx @nestjs/observe link
```

It installs `@nestjs/observe`, wires it into `AppModule` and `main.ts`, and writes the app key and secret into `.env`, which every `nest start` script (`start`, `start:dev`, `start:debug`) then loads. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand:

```bash
$ pnpm install @nestjs/observe
```

Then follow the [setup guide](https://docs.nestjs.com/observability/sdk) - it takes a single import and an app key.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
