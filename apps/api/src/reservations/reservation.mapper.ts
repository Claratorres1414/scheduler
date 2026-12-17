import type { Prisma } from '../generated/prisma/client';
import type { ReservationDto } from './reservation.dto';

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
