import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  Logger,
} from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { violationError } from './rule-violation';

const CONFLICTS = [
  {
    start: new Date('2027-01-05T17:00:00.000Z'),
    end: new Date('2027-01-05T18:00:00.000Z'),
  },
  {
    start: new Date('2027-01-07T17:00:00.000Z'),
    end: new Date('2027-01-07T18:00:00.000Z'),
  },
];

function catchException(exception: unknown) {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;

  new AllExceptionsFilter().catch(exception, host);

  return { status, body: json.mock.calls[0][0] as Record<string, unknown> };
}

describe('AllExceptionsFilter', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('inclui conflicts no JSON quando a exceção os traz', () => {
    const { status, body } = catchException(
      new HttpException(
        { message: 'One or more occurrences overlap', conflicts: CONFLICTS },
        409,
      ),
    );

    expect(status).toHaveBeenCalledWith(409);
    expect(body.conflicts).toEqual(CONFLICTS);
  });

  it('não inclui a chave conflicts quando a exceção não os traz', () => {
    const { body } = catchException(violationError({ kind: 'CONFLICT' }));

    expect(Object.keys(body).sort()).toEqual([
      'error',
      'message',
      'statusCode',
      'traceId',
    ]);
    expect(body).toMatchObject({
      statusCode: 409,
      error: 'Conflict',
      message: 'Resource already booked for this time range',
      traceId: null,
    });
  });

  it('descarta outros campos extras do corpo da exceção', () => {
    const { body } = catchException(
      new HttpException({ message: 'Bad input', foo: 'bar' }, 400),
    );

    expect(body).not.toHaveProperty('foo');
    expect(Object.keys(body).sort()).toEqual([
      'error',
      'message',
      'statusCode',
      'traceId',
    ]);
  });

  it('repassa conflicts de uma violação criada com violationError', () => {
    const { status, body } = catchException(
      violationError({ kind: 'CONFLICT' }, { conflicts: CONFLICTS }),
    );

    expect(status).toHaveBeenCalledWith(409);
    expect(body).toMatchObject({
      statusCode: 409,
      message: 'Resource already booked for this time range',
    });
    expect(body.conflicts).toEqual(CONFLICTS);
  });

  it('mantém o corpo de erro 400 de validação', () => {
    const { status, body } = catchException(
      new BadRequestException(['start must be ISO 8601', 'end is required']),
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'start must be ISO 8601; end is required',
      traceId: null,
    });
  });
});
