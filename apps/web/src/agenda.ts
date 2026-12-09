import type { Reservation } from './api/types';
import { atBusinessTime } from './time';

const SLOT_MINUTES = 30;
const OPENING_MINUTES = 8 * 60;
const CLOSING_MINUTES = 20 * 60;
const MAX_DURATION_MINUTES = 4 * 60;
const MINUTE_MS = 60_000;

export type Slot = { start: Date } & (
  | { kind: 'booked'; reservation: Reservation }
  | { kind: 'free' }
  | { kind: 'past' }
);

export function slotStarts(date: string): Date[] {
  return Array.from(
    { length: (CLOSING_MINUTES - OPENING_MINUTES) / SLOT_MINUTES },
    (_, i) => atBusinessTime(date, OPENING_MINUTES + i * SLOT_MINUTES),
  );
}

export function buildSlots(
  date: string,
  reservations: Reservation[],
  now: Date,
): Slot[] {
  return slotStarts(date).map((start) => {
    const end = start.getTime() + SLOT_MINUTES * MINUTE_MS;
    const reservation = reservations.find(
      (r) => r.start.getTime() < end && r.end.getTime() > start.getTime(),
    );
    if (reservation) return { start, kind: 'booked', reservation };
    return { start, kind: start.getTime() <= now.getTime() ? 'past' : 'free' };
  });
}

export function endOptions(
  date: string,
  start: Date,
  reservations: Reservation[],
): Date[] {
  const limit = Math.min(
    start.getTime() + MAX_DURATION_MINUTES * MINUTE_MS,
    atBusinessTime(date, CLOSING_MINUTES).getTime(),
    ...reservations
      .map((r) => r.start.getTime())
      .filter((t) => t > start.getTime()),
  );
  const options: Date[] = [];
  for (
    let t = start.getTime() + SLOT_MINUTES * MINUTE_MS;
    t <= limit;
    t += SLOT_MINUTES * MINUTE_MS
  ) {
    options.push(new Date(t));
  }
  return options;
}
