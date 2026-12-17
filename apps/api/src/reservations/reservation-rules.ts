import { TZDate } from '@date-fns/tz';
import { isSameDay } from 'date-fns';

export const BUSINESS_TZ = 'America/Sao_Paulo';

const SLOT_MS = 30 * 60 * 1000;
const MAX_DURATION_MS = 4 * 60 * 60 * 1000;
const OPENING_MINUTE = 8 * 60;
const CLOSING_MINUTE = 20 * 60;

export const VIOLATIONS = {
  MISALIGNED: {
    status: 400,
    message: 'start and end must be aligned to 30-minute slots',
  },
  INVALID_RANGE: { status: 400, message: 'end must be after start' },
  TOO_LONG: { status: 400, message: 'Reservations cannot exceed 4 hours' },
  OUTSIDE_BUSINESS_HOURS: {
    status: 400,
    message:
      'Reservations must fit within business hours (08:00-20:00 America/Sao_Paulo) on a single day',
  },
  IN_THE_PAST: {
    status: 422,
    message: 'Reservations must start in the future',
  },
  CONFLICT: {
    status: 409,
    message: 'Resource already booked for this time range',
  },
  NOT_OWNER: {
    status: 403,
    message: 'Only the owner can cancel this reservation',
  },
  NOT_CANCELLABLE: {
    status: 422,
    message:
      'Only confirmed reservations that have not started can be cancelled',
  },
  RESOURCE_NOT_FOUND: { status: 404, message: 'Resource not found' },
  RESERVATION_NOT_FOUND: { status: 404, message: 'Reservation not found' },
  SERIES_TOO_LONG: {
    status: 400,
    message: 'Recurring series cannot exceed 12 weeks or 50 occurrences',
  },
  START_NOT_IN_PATTERN: {
    status: 400,
    message: 'start must fall on one of the selected days of the week',
  },
  SERIES_NOT_FOUND: { status: 404, message: 'Series not found' },
  SERIES_CONFLICT: {
    status: 409,
    message: 'One or more occurrences overlap a confirmed reservation',
  },
} as const satisfies Record<string, { status: number; message: string }>;

export type RuleViolation = { kind: keyof typeof VIOLATIONS };

export interface CancellableReservation {
  userId: string;
  startAt: Date;
  status: 'CONFIRMED' | 'CANCELLED';
}

const isAligned = (date: Date) => date.getTime() % SLOT_MS === 0;

const minuteOfDay = (date: TZDate) => date.getHours() * 60 + date.getMinutes();

function withinBusinessHours(start: Date, end: Date): boolean {
  const localStart = new TZDate(start, BUSINESS_TZ);
  const localEnd = new TZDate(end, BUSINESS_TZ);
  return (
    isSameDay(localStart, localEnd) &&
    minuteOfDay(localStart) >= OPENING_MINUTE &&
    minuteOfDay(localEnd) <= CLOSING_MINUTE
  );
}

export function checkNewReservation(
  start: Date,
  end: Date,
  now: Date,
): RuleViolation | null {
  if (!isAligned(start) || !isAligned(end)) return { kind: 'MISALIGNED' };
  if (end <= start) return { kind: 'INVALID_RANGE' };
  if (end.getTime() - start.getTime() > MAX_DURATION_MS)
    return { kind: 'TOO_LONG' };
  if (!withinBusinessHours(start, end))
    return { kind: 'OUTSIDE_BUSINESS_HOURS' };
  if (start <= now) return { kind: 'IN_THE_PAST' };
  return null;
}

export function checkCancellation(
  reservation: CancellableReservation,
  userId: string,
  now: Date,
): RuleViolation | null {
  if (reservation.userId !== userId) return { kind: 'NOT_OWNER' };
  if (reservation.status !== 'CONFIRMED' || reservation.startAt <= now)
    return { kind: 'NOT_CANCELLABLE' };
  return null;
}

export function businessDayRange(date: string): { from: Date; to: Date } {
  const [year, month, day] = date.split('-').map(Number);
  return {
    from: new TZDate(year, month - 1, day, BUSINESS_TZ),
    to: new TZDate(year, month - 1, day + 1, BUSINESS_TZ),
  };
}
