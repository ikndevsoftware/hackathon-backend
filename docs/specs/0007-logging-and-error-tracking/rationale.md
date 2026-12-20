# 0007 · Rationale

## Context

The API is small but it runs a real event where fast visibility matters. Today logging is inconsistent: `console.log` and `console.error` with hand formatted strings in `mail.transport.ts`, `project.service.ts`, `hackathon.service.ts`, and `results.service.ts`, plus one Nest `Logger` in `user.service.ts`. There is no request log, no request id, and no global exception filter, so errors reach clients in Nest's default shape while successful calls use the project wrapper.

Without a decision, three problems persist. Failures on event day are hard to trace because there is no request context linking a log line to a user or a request. Secret material such as the Authorization header could land in a log or an error report. And each module keeps inventing its own log format, so nothing is uniformly searchable.

The project README already recommends NestJS Observe for trace, log, and error tracking, and the free tier covers 300,000 events a month, which is ample for one event.

## Options considered

### Option 1: NestJS Observe for logs, errors, and traces

One managed tool instruments the Nest app, captures logs, traces, exceptions, and request context, and exposes one dashboard. Wired with one command and configured by environment keys.

**Pros**:
- One tool, one dashboard, one set of credentials.
- Native NestJS 12 integration and the README already points to it.
- Free tier covers the event's volume.

**Cons**:
- Adds a hosted dependency and a vendor.
- Some control over log pipeline shape is limited compared with pino.

### Option 2: nestjs-pino for logs plus Sentry for errors

pino writes JSON logs, Sentry captures exceptions. Two well proven tools, each best in class.

**Pros**:
- Strong control over log format and transport.
- Sentry is a mature error tracker.

**Cons**:
- Two tools, two configs, two dashboards.
- More moving parts to operate for a one event API.

### Option 3: Built in Nest Logger shaped to JSON plus a tracker

Keep the built in logger, format it as JSON yourself, and add one tracker.

**Pros**:
- No new logging dependency.
- Smallest install.

**Cons**:
- You build and maintain the JSON shaping and request context yourself.
- Easy to drift back into ad hoc calls.

### Option 4: Self hosted OpenTelemetry with Grafana

Open standard instrumentation with a backend you run.

**Pros**:
- No vendor lock in.
- Full control.

**Cons**:
- Operationally heavy for this workload.
- Requires running and maintaining observability infrastructure.

## Rationale

Reuse and operational simplicity decide this. The project is a single small API run for one event, and the README already recommends Observe. One tool that instruments traces, logs, and errors removes the integration work of wiring pino and Sentry together, and the free tier is comfortably inside the expected volume. The pino plus Sentry path is genuinely better when you need tight control of the log pipeline, but that control costs a second system to configure and operate, which is the wrong trade here.

The strict redaction and fail open rules come from the same forces. On event day an outage of the tracker must never become an outage of the API, and a report is only useful if it cannot carry a leaked token or email.
