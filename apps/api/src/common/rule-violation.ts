import { HttpException } from '@nestjs/common';
import { RuleViolation, VIOLATIONS } from '../reservations/reservation-rules';

export function violationError({ kind }: RuleViolation): HttpException {
  const { status, message } = VIOLATIONS[kind];
  return new HttpException(message, status);
}
