import { describe, expect, it } from 'vitest';
import {
  filterAvailableRooms,
  RoomBooking,
  RoomCandidate,
  toBusinessInstant,
} from './room-availability';
import { checkNewReservation } from '../reservations/reservation-rules';

const START = toBusinessInstant('2026-12-21', '14:00');
const END = toBusinessInstant('2026-12-21', '16:00');

const room = (
  id: string,
  name: string,
  capacity: number | null,
): RoomCandidate => ({
  id,
  name,
  capacity,
});

const booking = (
  resourceId: string,
  startAt: Date,
  endAt: Date,
  status: RoomBooking['status'] = 'CONFIRMED',
): RoomBooking => ({ resourceId, startAt, endAt, status });

const at = (time: string) => toBusinessInstant('2026-12-21', time);

describe('filterAvailableRooms', () => {
  it('exclui sala com capacidade menor que people e inclui a de capacidade igual', () => {
    const rooms = [room('a', 'Pequena', 4), room('b', 'Exata', 5)];
    const result = filterAvailableRooms(rooms, [], START, END, 5);
    expect(result.map((r) => r.id)).toEqual(['b']);
  });

  it('não impõe limite superior de capacidade', () => {
    const rooms = [room('a', 'Grande', 40)];
    expect(filterAvailableRooms(rooms, [], START, END, 2)).toHaveLength(1);
  });

  it('exclui salas com capacidade nula', () => {
    const rooms = [room('a', 'Sem capacidade', null)];
    expect(filterAvailableRooms(rooms, [], START, END, 1)).toEqual([]);
  });

  it('exclui sala com reserva CONFIRMED sobreposta total ou parcialmente', () => {
    const rooms = [room('a', 'A', 8), room('b', 'B', 8), room('c', 'C', 8)];
    const bookings = [
      booking('a', at('13:00'), at('17:00')), // total
      booking('b', at('15:00'), at('17:00')), // parcial no fim
      booking('c', at('13:00'), at('15:00')), // parcial no início
    ];
    expect(filterAvailableRooms(rooms, bookings, START, END, 1)).toEqual([]);
  });

  it('reserva que apenas encosta no período não bloqueia a sala', () => {
    const rooms = [room('a', 'A', 8), room('b', 'B', 8)];
    const bookings = [
      booking('a', at('12:00'), at('14:00')), // termina no start
      booking('b', at('16:00'), at('18:00')), // começa no end
    ];
    expect(filterAvailableRooms(rooms, bookings, START, END, 1)).toHaveLength(
      2,
    );
  });

  it('reserva CANCELLED não bloqueia a sala', () => {
    const rooms = [room('a', 'A', 8)];
    const bookings = [booking('a', at('14:00'), at('16:00'), 'CANCELLED')];
    expect(filterAvailableRooms(rooms, bookings, START, END, 1)).toHaveLength(
      1,
    );
  });

  it('reserva em outra sala não bloqueia', () => {
    const rooms = [room('a', 'A', 8)];
    const bookings = [booking('outra', at('14:00'), at('16:00'))];
    expect(filterAvailableRooms(rooms, bookings, START, END, 1)).toHaveLength(
      1,
    );
  });

  it('ordena por capacidade crescente e, no empate, por nome', () => {
    const rooms = [
      room('1', 'Zeta', 8),
      room('2', 'Alfa', 12),
      room('3', 'Beta', 8),
      room('4', 'Alfa Menor', 6),
    ];
    const names = filterAvailableRooms(rooms, [], START, END, 1).map(
      (r) => r.name,
    );
    expect(names).toEqual(['Alfa Menor', 'Beta', 'Zeta', 'Alfa']);
  });
});

describe('toBusinessInstant', () => {
  it('converte data e HH:mm de São Paulo (UTC-3) no instante correto', () => {
    expect(toBusinessInstant('2026-12-21', '14:00').getTime()).toBe(
      Date.UTC(2026, 11, 21, 17),
    );
    expect(toBusinessInstant('2026-12-21', '08:30').getTime()).toBe(
      Date.UTC(2026, 11, 21, 11, 30),
    );
  });
});

describe('violações repassadas pelas regras de reserva', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const check = (date: string, start: string, end: string) =>
    checkNewReservation(
      toBusinessInstant(date, start),
      toBusinessInstant(date, end),
      now,
    )?.kind;

  it('horário desalinhado', () => {
    expect(check('2026-12-21', '14:15', '15:00')).toBe('MISALIGNED');
  });
  it('fim antes do início', () => {
    expect(check('2026-12-21', '16:00', '14:00')).toBe('INVALID_RANGE');
  });
  it('mais de 4 horas', () => {
    expect(check('2026-12-21', '09:00', '14:00')).toBe('TOO_LONG');
  });
  it('fora do expediente', () => {
    expect(check('2026-12-21', '07:00', '08:30')).toBe(
      'OUTSIDE_BUSINESS_HOURS',
    );
  });
  it('data no passado', () => {
    expect(check('2026-12-01', '14:00', '16:00')).toBe('IN_THE_PAST');
  });
});
