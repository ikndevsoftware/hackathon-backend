import { describe, expect, it } from 'vitest';
import { redact, resolveRequestId } from './log-fields.js';

describe('redact', () => {
  it('removes secrets and personal data before they reach output', () => {
    const output = JSON.stringify(
      redact({
        event: 'http.request',
        method: 'POST',
        authorization: 'Bearer super-secret-token',
        cookie: 'session=abc123',
        password: 'hunter2',
        token: 'tok_live_123',
        apiKey: 'key_live_123',
        email: 'person@example.com',
        nested: { email: 'nested@example.com', userId: 'user_1' },
      }),
    );

    for (const forbidden of [
      'super-secret-token',
      'session=abc123',
      'hunter2',
      'tok_live_123',
      'key_live_123',
      'person@example.com',
      'nested@example.com',
    ]) {
      expect(output).not.toContain(forbidden);
    }

    expect(output).toContain('user_1');
    expect(output).toContain('http.request');
    expect(output).toContain('POST');
  });

  it('keeps safe scalar fields untouched', () => {
    expect(
      redact({ event: 'hackathon.joined', userId: 'user_1', status: 201 }),
    ).toEqual({ event: 'hackathon.joined', userId: 'user_1', status: 201 });
  });
});

describe('resolveRequestId', () => {
  it('reuses an inbound x-request-id', () => {
    expect(resolveRequestId({ headers: { 'x-request-id': 'abc-123' } })).toBe(
      'abc-123',
    );
  });

  it('generates and stores an id when none is present', () => {
    const request: { headers: Record<string, string>; requestId?: string } = {
      headers: {},
    };

    const id = resolveRequestId(request);

    expect(id).toBeTruthy();
    expect(request.requestId).toBe(id);
  });
});
