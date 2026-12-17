import type { Prisma } from '../generated/prisma/client';
import type {
  ReservationDto,
  ReservationSeriesDto,
  ReservationSeriesPreviewDto,
} from './reservation.dto';
import { DayOfWeek, Occurrence } from './reservation-series';

export const reservationInclude = {
  resource: { select: { id: true, name: true, type: true } },
  user: { select: { id: true, name: true } },
} satisfies Prisma.ReservationInclude;

type ReservationRow = Prisma.ReservationGetPayload<{
  include: typeof reservationInclude;
}>;

export function toReservationResponse(row: ReservationRow): ReservationDto {
  return {
    id: row.id,
    resource: row.resource,
    user: row.user,
    start: row.startAt,
    end: row.endAt,
    status: row.status,
    createdAt: row.createdAt,
    cancelledAt: row.cancelledAt,
    seriesId: row.seriesId,
  };
}

/** Ordem canônica (segunda a domingo), usada para gravar e devolver os dias. */
const DAY_ORDER: readonly DayOfWeek[] = Object.values(DayOfWeek);

/** Grava `["THU","TUE"]` como `"TUE,THU"`: a ordem canônica evita duplicatas de representação. */
export function encodeDaysOfWeek(days: readonly DayOfWeek[]): string {
  return [...new Set(days)]
    .sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b))
    .join(',');
}

export const seriesInclude = {
  resource: { select: { id: true, name: true, type: true } },
  user: { select: { id: true, name: true } },
  reservations: {
    include: reservationInclude,
    orderBy: { startAt: 'asc' },
  },
} satisfies Prisma.ReservationSeriesInclude;

type SeriesRow = Prisma.ReservationSeriesGetPayload<{
  include: typeof seriesInclude;
}>;

export interface SeriesPreviewInput {
  resource: ReservationSeriesPreviewDto['resource'];
  user: ReservationSeriesPreviewDto['user'];
  daysOfWeek: DayOfWeek[];
  interval: number;
  until: string;
  free: Occurrence[];
  conflicts: Occurrence[];
}

/** Prévia (`dryRun`): datas livres em `reservations` e em conflito em `skipped`. */
export function toSeriesPreviewResponse(
  input: SeriesPreviewInput,
): ReservationSeriesPreviewDto {
  return {
    id: null,
    resource: input.resource,
    user: input.user,
    daysOfWeek: encodeDaysOfWeek(input.daysOfWeek).split(',') as DayOfWeek[],
    interval: input.interval,
    until: input.until,
    reservations: input.free.map((o) => ({ start: o.start, end: o.end })),
    skipped: input.conflicts.map((o) => ({
      start: o.start,
      end: o.end,
      reason: 'CONFLICT',
    })),
  };
}

export function toSeriesResponse(
  row: SeriesRow,
  skipped: ReservationSeriesDto['skipped'] = [],
): ReservationSeriesDto {
  return {
    id: row.id,
    resource: row.resource,
    user: row.user,
    daysOfWeek: row.daysOfWeek.split(',') as DayOfWeek[],
    interval: row.interval,
    until: row.until,
    reservations: row.reservations.map(toReservationResponse),
    skipped,
  };
}
