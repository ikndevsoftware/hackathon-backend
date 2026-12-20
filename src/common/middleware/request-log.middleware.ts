import { Logger } from '@nestjs/common';
import type { TracerService } from '@nestjs/observe';
import type { NextFunction, Request, Response } from 'express';
import {
  redact,
  requestUserId,
  resolveRequestId,
  type RequestIdentity,
} from '../logging/log-fields.js';

type RequestWithIdentity = Request & RequestIdentity;

interface ErrorContext {
  method: string;
  path: string;
  status: number;
  requestId: string;
  userId?: string;
}

/**
 * HTTP layer request logger. It runs before routing, so it also covers
 * unmatched paths and Better Auth routes that never reach a Nest handler.
 * The line is written when the response finishes, so status and duration are
 * final. A 5xx that the exception filter did not report (auth routes bypass
 * the Nest pipeline) is sent to the tracker here.
 */
export function createRequestLogMiddleware(tracer: TracerService) {
  const logger = new Logger('HTTP');

  return (
    request: RequestWithIdentity,
    response: Response,
    next: NextFunction,
  ): void => {
    const startedAt = Date.now();
    const requestId = resolveRequestId(request);
    response.setHeader('x-request-id', requestId);

    let logged = false;
    const logRequest = (): void => {
      if (logged) return;
      logged = true;

      const rawPath = request.originalUrl ?? request.url ?? '';
      const path = rawPath.split('?')[0];
      const status = response.statusCode;
      const userId = requestUserId(request);
      const context: ErrorContext = {
        method: request.method ?? 'GET',
        path,
        status,
        requestId,
        ...(userId ? { userId } : {}),
      };

      try {
        logger.log(
          redact({
            event: 'http.request',
            ...context,
            durationMs: Date.now() - startedAt,
          }),
        );
      } catch {
        // Logging must never turn into a second failure.
      }

      if (status >= 500 && !request.telemetryReported) {
        reportServerError(tracer, logger, context);
      }
    };

    response.on('finish', logRequest);
    response.on('close', logRequest);
    next();
  };
}

function reportServerError(
  tracer: TracerService,
  logger: Logger,
  context: ErrorContext,
): void {
  const error = new Error(`Unhandled ${context.status} response`);

  try {
    logger.error(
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
    void tracer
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
