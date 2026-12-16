import { TZDate } from '@date-fns/tz';
import { BUSINESS_TZ } from '../reservations/reservation-rules';

export interface RoomCandidate {
  id: string;
  name: string;
  capacity: number | null;
}

export interface RoomBooking {
  resourceId: string;
  startAt: Date;
  endAt: Date;
  status: 'CONFIRMED' | 'CANCELLED';
}

/** Converte `YYYY-MM-DD` + `HH:mm` (hora de São Paulo) no instante correspondente. */
export function toBusinessInstant(date: string, time: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new TZDate(year, month - 1, day, hours, minutes, BUSINESS_TZ);
}

/**
 * Salas com capacidade >= people, sem reserva CONFIRMED sobreposta ao período.
 * Sobreposição: reserva.startAt < end && reserva.endAt > start (igual ao ReservationsService).
 * Ordena por capacidade crescente e, em empate, por nome.
 */
export function filterAvailableRooms<T extends RoomCandidate>(
  rooms: T[],
  bookings: RoomBooking[],
  start: Date,
  end: Date,
  people: number,
): T[] {
  return rooms
    .filter((room) => room.capacity !== null && room.capacity >= people)
    .filter(
      (room) =>
        !bookings.some(
          (b) =>
            b.resourceId === room.id &&
            b.status === 'CONFIRMED' &&
            b.startAt < end &&
            b.endAt > start,
        ),
    )
    .sort(
      (a, b) =>
        (a.capacity ?? 0) - (b.capacity ?? 0) || a.name.localeCompare(b.name),
    );
}
