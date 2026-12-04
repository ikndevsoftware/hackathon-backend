import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { TracerService } from '@nestjs/observe';
import type { Request, Response } from 'express';
import {
  redact,
  requestUserId,
  resolveRequestId,
  type RequestIdentity,
} from '../logging/log-fields.js';
import { isHealthPath } from '../http/health-paths.js';

const AUTH_BASE_PATH = '/api/auth';

interface ErrorContext {
  method: string;
  path: string;
  status: number;
  requestId: string;
  userId?: string;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  constructor(private readonly tracer: TracerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request & RequestIdentity>();
    const response = http.getResponse<Response>();

    const rawPath = request.originalUrl ?? request.url ?? '';
    const path = rawPath.split('?')[0];
    const requestId = resolveRequestId(request);
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    response.setHeader('x-request-id', requestId);

    const userId = requestUserId(request);
    const context: ErrorContext = {
      method: request.method ?? 'GET',
      path,
      status,
      requestId,
      ...(userId ? { userId } : {}),
    };

    if (status >= 500) {
      request.telemetryReported = true;
      this.report(exception, context);
    } else if (status === HttpStatus.UNAUTHORIZED || status === HttpStatus.FORBIDDEN) {
      this.logger.warn(redact({ event: 'auth.denied', ...context }));
    } else {
      this.logger.warn(redact({ event: 'http.client_error', ...context }));
    }

    // Better Auth owns the shape of its own routes; do not wrap them. Report
    // and log first so auth failures still reach Observe and the log line.
    if (path === AUTH_BASE_PATH || path.startsWith(`${AUTH_BASE_PATH}/`)) {
      const body =
        exception instanceof HttpException
          ? exception.getResponse()
          : { statusCode: status, message: 'Internal server error' };

      response.status(status).json(body);
      return;
    }

    if (isHealthPath(path)) {
      const body =
        exception instanceof HttpException
          ? exception.getResponse()
          : { statusCode: status, message: 'Internal server error' };

      response.status(status).json(body);
      return;
    }

    const { message, data } = describe(exception, status);

    response.status(status).json({
      statusCode: status,
      message,
      data,
      requestId,
    });
  }

  private report(exception: unknown, context: ErrorContext): void {
    const error =
      exception instanceof Error ? exception : new Error(String(exception));

    try {
      this.logger.error(
        redact({
          event: 'http.error',
          ...context,
          error: error.message,
        }),
      );
    } catch {
      // Logging must never turn into a second failure.
    }

    try {
      void this.tracer
        .captureError(error, {
          requestId: context.requestId,
          method: context.method,
          path: context.path,
          status: context.status,
          ...(context.userId ? { userId: context.userId } : {}),
        })
        .catch(() => undefined);
    } catch {
      // Reporting must never fail the request.
    }
  }
}

function describe(
  exception: unknown,
  status: number,
): { message: string; data: unknown } {
  if (status >= 500) {
    return { message: 'Internal server error', data: null };
  }

  if (exception instanceof HttpException) {
    const payload = exception.getResponse();

    if (typeof payload === 'string') {
      return { message: payload, data: null };
    }

    const record = payload as Record<string, unknown>;
    const rawMessage = record.message;

    if (Array.isArray(rawMessage)) {
      return { message: 'Validation failed', data: rawMessage };
    }

    return {
      message:
        typeof rawMessage === 'string' ? rawMessage : exception.message,
      data: record.data ?? null,
    };
  }

  return { message: 'Request failed', data: null };
}
