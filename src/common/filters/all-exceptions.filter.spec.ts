import { HttpException, type ArgumentsHost } from '@nestjs/common';
import type { TracerService } from '@nestjs/observe';
import { describe, expect, it, vi } from 'vitest';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

interface FakeRequest {
  method: string;
  originalUrl: string;
  headers: Record<string, string>;
}

function createHost(
  request: FakeRequest,
  response: Record<string, unknown>,
): ArgumentsHost {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
}

function createResponse() {
  const response = {
    setHeader: vi.fn(),
    status: vi.fn(),
    json: vi.fn(),
  };
  response.status.mockReturnValue(response);
  return response;
}

function authRequest(): FakeRequest {
  return {
    method: 'POST',
    originalUrl: '/api/auth/sign-in/email',
    headers: {},
  };
}

describe('AllExceptionsFilter auth routes', () => {
  it('reports a server error on an auth route to the tracer', () => {
    const tracer = { captureError: vi.fn().mockResolvedValue(undefined) };
    const filter = new AllExceptionsFilter(tracer as unknown as TracerService);
    const response = createResponse();

    filter.catch(
      new Error('sign in blew up'),
      createHost(authRequest(), response),
    );

    expect(tracer.captureError).toHaveBeenCalledTimes(1);
    const [error, fields] = tracer.captureError.mock.calls[0];
    expect((error as Error).message).toBe('sign in blew up');
    expect(fields).toMatchObject({
      path: '/api/auth/sign-in/email',
      status: 500,
    });
  });

  it('keeps the Better Auth response shape instead of wrapping it', () => {
    const tracer = { captureError: vi.fn().mockResolvedValue(undefined) };
    const filter = new AllExceptionsFilter(tracer as unknown as TracerService);
    const response = createResponse();
    const body = { code: 'INVALID_EMAIL' };

    filter.catch(
      new HttpException(body, 400),
      createHost(authRequest(), response),
    );

    expect(response.json).toHaveBeenCalledWith(body);
  });
});
