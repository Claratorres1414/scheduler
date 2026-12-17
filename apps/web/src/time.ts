import { TZDate, tz } from '@date-fns/tz';
import { format } from 'date-fns';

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
