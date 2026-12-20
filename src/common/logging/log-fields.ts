import { randomUUID } from 'node:crypto';

const REDACTED = '[REDACTED]';

// Value masks that apply regardless of the key they arrive under.
const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_PATTERN = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;

// Keys whose values must never leave the process, matched case-insensitively
// and ignoring separators, so `x-api-key`, `apiKey` and `API_KEY` are one.
const SENSITIVE_KEY_PATTERN =
  /^(authorization|cookie|set-cookie|password|passwd|secret|token|accesstoken|refreshtoken|idtoken|apikey|xapikey|credential|credentials|session)$/i;

function normalizeKey(key: string): string {
  return key.replace(/[-_]/g, '').toLowerCase();
}

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERN.test(normalizeKey(key));
}

function scrubString(value: string): string {
  return value
    .replace(EMAIL_PATTERN, REDACTED)
    .replace(JWT_PATTERN, REDACTED)
    .replace(BEARER_PATTERN, `Bearer ${REDACTED}`);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Deep redaction for anything headed to a log line or a tracker payload.
 * Sensitive keys are masked, and email addresses, bearer tokens, and JWTs are
 * masked wherever they appear inside a string. The returned value keeps its
 * shape but never carries the original secret.
 */
export function redact(value: unknown, seen = new WeakSet<object>()): unknown {
  if (typeof value === 'string') {
    return scrubString(value);
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) return REDACTED;
    seen.add(value);
    return value.map((item) => redact(item, seen));
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: scrubString(value.message),
    };
  }

  if (isPlainObject(value)) {
    if (seen.has(value)) return REDACTED;
    seen.add(value);

    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (isSensitiveKey(key)) {
        output[key] = REDACTED;
        continue;
      }
      output[key] = redact(item, seen);
    }
    return output;
  }

  return value;
}

export interface RequestIdentity {
  headers?:
    | Record<string, string | string[] | undefined>
    | { [key: string]: string | string[] | undefined };
  requestId?: string;
  user?: { id?: string } | null;
  session?: { user?: { id?: string } | null } | null;
  telemetryReported?: boolean;
}

/**
 * Reuses an inbound `x-request-id` when present, otherwise mints one. The
 * resolved id is also written back onto the request so downstream code (the
 * exception filter, log lines) sees the same value.
 */
export function resolveRequestId(request: RequestIdentity): string {
  if (request.requestId) return request.requestId;

  const header = request.headers?.['x-request-id'];
  const inbound = Array.isArray(header) ? header[0] : header;
  const requestId = inbound?.trim() ? inbound.trim() : randomUUID();

  request.requestId = requestId;
  return requestId;
}

export function requestUserId(request: RequestIdentity): string | undefined {
  return request.user?.id ?? request.session?.user?.id ?? undefined;
}
