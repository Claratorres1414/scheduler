import { TZDate, tz } from '@date-fns/tz';
import { format } from 'date-fns';
import type { DayOfWeek } from './api/types';

export const BUSINESS_TZ = 'America/Sao_Paulo';

const inBusinessTz = { in: tz(BUSINESS_TZ) };

export const todayInBusinessTz = (now = new Date()) =>
  format(now, 'yyyy-MM-dd', inBusinessTz);

export const formatDate = (instant: Date) =>
  format(instant, 'dd/MM/yyyy', inBusinessTz);

export const formatTime = (instant: Date) =>
  format(instant, 'HH:mm', inBusinessTz);

export function atBusinessTime(
  date: string,
  minutesFromMidnight: number,
): Date {
  const [year, month, day] = date.split('-').map(Number);
  const hours = Math.floor(minutesFromMidnight / 60);
  return new Date(
    new TZDate(
      year,
      month - 1,
      day,
      hours,
      minutesFromMidnight % 60,
      BUSINESS_TZ,
    ).getTime(),
  );
}

/** Data local de São Paulo do instante, no formato `YYYY-MM-DD`. */
export const businessDateOf = (instant: Date) =>
  format(instant, 'yyyy-MM-dd', inBusinessTz);

const DAYS_OF_WEEK: DayOfWeek[] = [
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
  'SUN',
];

/** Dia da semana em São Paulo (`i` do date-fns é ISO: 1 = segunda). */
export function businessDayOfWeek(instant: Date): DayOfWeek {
  return DAYS_OF_WEEK[Number(format(instant, 'i', inBusinessTz)) - 1];
}

/** Soma dias a uma data `YYYY-MM-DD` sem depender do fuso do navegador. */
export function addDaysToDate(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}
