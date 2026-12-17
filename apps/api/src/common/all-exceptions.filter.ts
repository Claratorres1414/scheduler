import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { SpanStatusCode, trace } from '@opentelemetry/api';
import type { Response } from 'express';
import { STATUS_CODES } from 'node:http';

function clientMessage(exception: HttpException): string {
  const body = exception.getResponse();
  if (typeof body === 'string') return body;
  const { message } = body as { message?: string | string[] };
  if (Array.isArray(message)) return message.join('; ');
  return message ?? exception.message;
}

function clientConflicts(
  exception: HttpException,
): { start: Date; end: Date }[] | undefined {
  const body = exception.getResponse();
  if (typeof body === 'string') return undefined;
  const { conflicts } = body as { conflicts?: { start: Date; end: Date }[] };
  return conflicts;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const span = trace.getActiveSpan();
    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const message =
      exception instanceof HttpException && statusCode < 500
        ? clientMessage(exception)
        : 'Internal server error';

    if (statusCode >= 500) {
      const error =
        exception instanceof Error ? exception : new Error(String(exception));
      span?.recordException(error);
      span?.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
      this.logger.error({ err: error, statusCode }, error.message);
    } else {
      this.logger.warn({ statusCode }, message);
    }

    const conflicts =
      exception instanceof HttpException && statusCode < 500
        ? clientConflicts(exception)
        : undefined;

    response.status(statusCode).json({
      statusCode,
      error: STATUS_CODES[statusCode] ?? 'Error',
      message,
      traceId: span?.spanContext().traceId ?? null,
      ...(conflicts && { conflicts }),
    });
  }
}
