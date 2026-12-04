import { Logger } from '@nestjs/common';
import type { TracerService } from '@nestjs/observe';
import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRequestLogMiddleware } from './request-log.middleware.js';

type FinishHandler = () => void;

function createRequest(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    method: 'GET',
    originalUrl: '/missing',
    headers: {},
    ...overrides,
  } as unknown as Request & Record<string, unknown>;
}

function createResponse(statusCode: number) {
  const handlers: Record<string, FinishHandler[]> = {};
  const response = {
    statusCode,
    setHeader: vi.fn(),
    on: vi.fn((event: string, handler: FinishHandler) => {
      (handlers[event] ??= []).push(handler);
      return response;
    }),
  };
  const finish = () => {
    for (const handler of handlers.finish ?? []) handler();
  };
  return { response: response as unknown as Response, finish };
}

function run(
  request: Request,
  response: Response,
  tracer: { captureError: ReturnType<typeof vi.fn> },
): void {
  const middleware = createRequestLogMiddleware(
    tracer as unknown as TracerService,
  );
  middleware(request, response, (() => undefined) as NextFunction);
}

describe('createRequestLogMiddleware', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs a line for a request that never reaches a Nest handler', () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    const tracer = { captureError: vi.fn() };
    const request = createRequest();
    const { response, finish } = createResponse(404);

    run(request, response, tracer);
    finish();

    expect(log).toHaveBeenCalledTimes(1);
    const payload = log.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      event: 'http.request',
      method: 'GET',
      path: '/missing',
      status: 404,
    });
    expect(payload.requestId).toBeTruthy();
    expect(typeof payload.durationMs).toBe('number');
    expect(tracer.captureError).not.toHaveBeenCalled();
  });

  it('reports an auth route 5xx that the Nest filter never saw', () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    const tracer = { captureError: vi.fn().mockResolvedValue(undefined) };
    const request = createRequest({ originalUrl: '/api/auth/sign-in/email' });
    const { response, finish } = createResponse(500);

    run(request, response, tracer);
    finish();

    expect(tracer.captureError).toHaveBeenCalledTimes(1);
    const [, fields] = tracer.captureError.mock.calls[0];
    expect(fields).toMatchObject({
      path: '/api/auth/sign-in/email',
      status: 500,
    });
  });

  it('does not report a 5xx the exception filter already reported', () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    const tracer = { captureError: vi.fn() };
    const request = createRequest({
      originalUrl: '/api/projects',
      telemetryReported: true,
    });
    const { response, finish } = createResponse(500);

    run(request, response, tracer);
    finish();

    expect(tracer.captureError).not.toHaveBeenCalled();
  });

  it('logs once when both finish and close fire', () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    const tracer = { captureError: vi.fn() };
    const request = createRequest();
    const { response, finish } = createResponse(200);

    run(request, response, tracer);
    finish();
    finish();

    expect(log).toHaveBeenCalledTimes(1);
  });
});
