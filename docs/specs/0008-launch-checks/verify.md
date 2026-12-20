# Verify: Launch checks · spec 0008 · updated 2026-12-04
_Steps derived from spec 0008 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## Commands

- [x] Boot with `NODE_ENV=production` and no `CORS_ORIGINS` -> process exits nonzero with one error listing `CORS_ORIGINS` and no values → AC-1
- [x] Boot with `NODE_ENV=production` and every required value but one removed -> the error names that value, never its value → AC-1
- [x] Boot with `NODE_ENV=production` and `ARCJET_MODE=DRY_RUN` -> process exits nonzero with a message naming `ARCJET_MODE` and `LIVE` → AC-2
- [x] Boot with `NODE_ENV=development` and unset `CORS_ORIGINS` -> app starts, allows `http://localhost:5173` and `http://localhost:3000` → AC-3, AC-4
- [x] Boot in production with full values and `ARCJET_MODE=LIVE`, then `curl -i http://localhost:<port>/health` -> 200, `Content-Security-Policy` and other helmet headers present, `Strict-Transport-Security` present, no `x-powered-by` → AC-5, AC-6
- [x] Same production boot, `curl -i -H 'Origin: https://app.example.com' .../health` -> `Access-Control-Allow-Origin: https://app.example.com` and `Access-Control-Allow-Credentials: true` → AC-4, AC-5
- [x] Same production boot, `curl -i -H 'Origin: https://evil.example.com' .../health` -> no `Access-Control-Allow-Origin` header → AC-4
- [x] Development boot, `curl -i .../health` -> no `Strict-Transport-Security` header → AC-5
- [x] Database up, `curl .../health` -> 200 body exactly `{"status":"ok"}` with no session → AC-6
- [x] Database up, `curl .../ready` -> 200 body exactly `{"status":"ok"}` with no session → AC-7
- [x] Database down (`DATABASE_URL` points at an unreachable host), `curl -i .../ready` -> 503 body exactly `{"status":"error","checks":{"database":"down"}}`, no raw driver error in the body → AC-7
- [x] Hammer `/health` and `/ready` past the Arcjet 10 per 60s limit -> both keep answering 200, while a normal route still reaches Arcjet → AC-6, AC-7, AC-8

## Acceptance-criteria coverage

- AC-1 … missing value boot steps
- AC-2 … DRY_RUN boot step
- AC-3 … development boot with unset origins
- AC-4 … approved vs unapproved origin steps
- AC-5 … helmet, no `x-powered-by`, HSTS dev vs prod steps
- AC-6 … health 200 and no limit step
- AC-7 … ready 200 and ready 503 steps
- AC-8 … hammer health while a normal route still hits Arcjet
- AC-9 … covered by the boot order in `src/main.ts` (validate before the dynamic `AppModule` import) and the production boot steps above
