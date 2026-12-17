import { HttpException } from '@nestjs/common';
import { RuleViolation, VIOLATIONS } from '../reservations/reservation-rules';

export interface ViolationDetails {
  conflicts?: { start: Date; end: Date }[];
}

export function violationError(
  { kind }: RuleViolation,
  details?: ViolationDetails,
): HttpException {
  const { status, message } = VIOLATIONS[kind];
  if (!details?.conflicts) return new HttpException(message, status);
  return new HttpException({ message, conflicts: details.conflicts }, status);
}
