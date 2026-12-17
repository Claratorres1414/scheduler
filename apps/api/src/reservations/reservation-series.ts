import { TZDate } from '@date-fns/tz';
import {
  businessDayRange,
  BUSINESS_TZ,
  checkNewReservation,
  RuleViolation,
} from './reservation-rules';

export enum DayOfWeek {
  MON = 'MON',
  TUE = 'TUE',
  WED = 'WED',
  THU = 'THU',
  FRI = 'FRI',
  SAT = 'SAT',
  SUN = 'SUN',
}

/** Índice = deslocamento a partir da segunda-feira da semana (seg = 0). */
const WEEK_ORDER: readonly DayOfWeek[] = [
  DayOfWeek.MON,
  DayOfWeek.TUE,
  DayOfWeek.WED,
  DayOfWeek.THU,
  DayOfWeek.FRI,
  DayOfWeek.SAT,
  DayOfWeek.SUN,
];

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SPAN_DAYS = 84;
const MAX_OCCURRENCES = 50;

export interface SeriesPattern {
  start: Date;
  end: Date;
  daysOfWeek: DayOfWeek[];
  interval: number;
  /** `YYYY-MM-DD`, data local de São Paulo, inclusiva. */
  until: string;
}

export interface Occurrence {
  start: Date;
  end: Date;
}

interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

/** Dias desde 1970-01-01 para uma data de calendário (aritmética só de calendário). */
const toDayNumber = ({ year, month, day }: CalendarDate): number =>
  Date.UTC(year, month - 1, day) / DAY_MS;

const fromDayNumber = (dayNumber: number): CalendarDate => {
  const date = new Date(dayNumber * DAY_MS);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
};

const parseUntil = (until: string): number => {
  const [year, month, day] = until.split('-').map(Number);
  return toDayNumber({ year, month, day });
};

/** 0 = segunda … 6 = domingo. 1970-01-01 foi uma quinta-feira (índice 3). */
const weekIndexOf = (dayNumber: number): number =>
  (((dayNumber + 3) % 7) + 7) % 7;

const localCalendarOf = (instant: Date): CalendarDate => {
  const local = new TZDate(instant, BUSINESS_TZ);
  return {
    year: local.getFullYear(),
    month: local.getMonth() + 1,
    day: local.getDate(),
  };
};

export function expandOccurrences(pattern: SeriesPattern): Occurrence[] {
  const { start, end, daysOfWeek, interval, until } = pattern;
  if (!Number.isInteger(interval) || interval < 1) {
    throw new RangeError('interval must be a positive integer');
  }

  const local = new TZDate(start, BUSINESS_TZ);
  const hour = local.getHours();
  const minute = local.getMinutes();
  const durationMs = end.getTime() - start.getTime();

  const startDay = toDayNumber(localCalendarOf(start));
  const untilDay = parseUntil(until);
  const firstMonday = startDay - weekIndexOf(startDay);
  const offsets = [...new Set(daysOfWeek.map((d) => WEEK_ORDER.indexOf(d)))];

  const occurrences: Occurrence[] = [];
  for (let week = 0; ; week += interval) {
    const monday = firstMonday + week * 7;
    if (monday > untilDay) break;

    for (const offset of offsets) {
      const dayNumber = monday + offset;
      if (dayNumber < startDay || dayNumber > untilDay) continue;

      const { year, month, day } = fromDayNumber(dayNumber);
      const occurrenceStart = new TZDate(
        year,
        month - 1,
        day,
        hour,
        minute,
        BUSINESS_TZ,
      );
      occurrences.push({
        start: new Date(occurrenceStart.getTime()),
        end: new Date(occurrenceStart.getTime() + durationMs),
      });
    }
  }

  return occurrences.sort((a, b) => a.start.getTime() - b.start.getTime());
}

export function checkNewSeries(
  pattern: SeriesPattern,
  now: Date,
): RuleViolation | null {
  const first = checkNewReservation(pattern.start, pattern.end, now);
  if (first) return first;

  const startDay = toDayNumber(localCalendarOf(pattern.start));
  const startDayOfWeek = WEEK_ORDER[weekIndexOf(startDay)];
  if (!pattern.daysOfWeek.includes(startDayOfWeek)) {
    return { kind: 'START_NOT_IN_PATTERN' };
  }

  if (parseUntil(pattern.until) < startDay) {
    return { kind: 'INVALID_RANGE' };
  }

  const occurrences = expandOccurrences(pattern);
  const lastDay = toDayNumber(
    localCalendarOf(occurrences[occurrences.length - 1].start),
  );
  if (
    occurrences.length > MAX_OCCURRENCES ||
    lastDay - startDay > MAX_SPAN_DAYS
  ) {
    return { kind: 'SERIES_TOO_LONG' };
  }

  for (const occurrence of occurrences) {
    const violation = checkNewReservation(
      occurrence.start,
      occurrence.end,
      now,
    );
    if (violation) return violation;
  }

  return null;
}

export interface ExistingReservation {
  startAt: Date;
  endAt: Date;
  status: 'CONFIRMED' | 'CANCELLED';
}

/**
 * Separa as ocorrências em livres e em conflito, mantendo a ordem. Conflito é
 * sobreposição com reserva CONFIRMED, com o mesmo critério de
 * `startAt < end && endAt > start` usado no banco; encostar não conta.
 */
export function partitionByConflict(
  occurrences: Occurrence[],
  existing: ExistingReservation[],
): { free: Occurrence[]; conflicts: Occurrence[] } {
  const confirmed = existing.filter((r) => r.status === 'CONFIRMED');
  const overlaps = (occurrence: Occurrence) =>
    confirmed.some(
      (r) => r.startAt < occurrence.end && r.endAt > occurrence.start,
    );
  return {
    free: occurrences.filter((occurrence) => !overlaps(occurrence)),
    conflicts: occurrences.filter(overlaps),
  };
}

/** Ocorrências que se sobrepõem a uma reserva CONFIRMED. */
export function findConflicts(
  occurrences: Occurrence[],
  existing: ExistingReservation[],
): Occurrence[] {
  return partitionByConflict(occurrences, existing).conflicts;
}

export interface SeriesOccurrence {
  startAt: Date;
  status: 'CONFIRMED' | 'CANCELLED';
}

/**
 * Ocorrências que o cancelamento de série pode tocar: CONFIRMED e ainda não
 * iniciadas. Com `from` (`YYYY-MM-DD`, dia local de SP), só as que começam nesse
 * dia ou depois.
 */
export function selectCancellable<T extends SeriesOccurrence>(
  occurrences: T[],
  now: Date,
  from?: string,
): T[] {
  const fromInstant = from ? businessDayRange(from).from : null;
  return occurrences.filter(
    (o) =>
      o.status === 'CONFIRMED' &&
      o.startAt > now &&
      (fromInstant === null || o.startAt >= fromInstant),
  );
}
