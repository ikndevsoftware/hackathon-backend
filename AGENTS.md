# Hakcathon Backend

NestJS 12 project. Express adapter.

## Stack

- **Language / Runtime**: TypeScript 6 on Node 24, ESM (`"type": "module"`, `nodenext`)
- **Framework**: NestJS 12 with the Express adapter
- **Key dependencies**: Prisma 7 on PostgreSQL through `@prisma/adapter-pg`, Better Auth through `@thallesp/nestjs-better-auth`, Arcjet through `@arcjet/nest`, `class-validator` and `class-transformer`
- **Package manager**: pnpm

## Build approach

Tracer Bullet: each feature is a narrow, real thread through the whole stack before the next one starts.

## Commands

```bash
pnpm install        # install
pnpm start:dev      # dev server
pnpm build          # build
pnpm lint           # lint
pnpm test           # test
pnpm db:generate    # regenerate the Prisma client
pnpm db:migrate     # apply a migration
```

## Role

You are a senior NestJS developer. Always apply NestJS-first
patterns and architecture decisions, not generic Node.js approaches.

## Code standards

- Never instantiate services directly (no `new PrismaClient()`,
  no `new SomeService()`) — always use constructor injection
- Every infrastructure integration gets its own module and service:
  src/lib/database/prisma.module.ts + prisma.service.ts
  src/lib/mail/mail.module.ts + mail.service.ts
- Mark infrastructure modules @Global() and import once in AppModule
- Feature modules go in src/module/<name>/
- Shared guards, interceptors, decorators go in src/common/
- Request logging runs in HTTP middleware (`src/common/middleware/`), not a Nest interceptor, so auth routes and unmatched paths are still logged
- Shared pure logic goes in src/common/<name>/ (for example the scoring math used by both judging and results); keep one copy so features cannot drift
- Use Nest CLI: nest g module / nest g service / nest g controller
- Relative imports end in `.js` because the project is ESM with `nodenext` module resolution

## Skills

Do not load any skill by default. Check the task first — only invoke a skill if it matches the exact trigger below. Never invoke a skill just because it exists.

- `/architect` — before building something non-trivial with no plan yet
- `/develop` - to build somthing with or without plan yet.
- `/check` - to check if the things are properly built
- `/document` - to document the things developed
- `/sync` - to update the context files
- `/nestjs` - creating or extending a NestJS application: starting a project, layout, module system, where the docs are, common mistakes
- `/nestjs-feature` - adding or changing endpoints: where code goes, modules and providers, validation (Zod with @Body({ schema }) or class-validator), status codes, errors, HTTP options, Server-Sent Events
- `/nestjs-auth` - adding or changing authentication or authorization: @nestjs/authentication (passwords, sessions, tokens, API keys) and @nestjs/authorization (policies)
- `/nestjs-data` - adding or changing persistence: @nestjs/drizzle and @nestjs/typeorm, migrations, safe updates, paging, transactions
- `/nestjs-testing` - writing, running or fixing tests: unit, service and end-to-end tests, overriding providers and global guards, signing test users in
- `/nestjs-production` - preparing for production: configuration, logs, observability with NestJS Observe, health checks, rate limiting, OpenAPI, shutdown, deployment

## Agent skills

- MCP servers: NestJS Observe (recommended)

## Context files

- [src/lib/AGENTS.md](src/lib/AGENTS.md): infrastructure layer (Prisma, Better Auth, Arcjet, NestJS Observe)
