import { TZDate } from '@date-fns/tz';
import { describe, expect, it } from 'vitest';
import { toBusinessInstant } from '../rooms/room-availability';
import { BUSINESS_TZ } from './reservation-rules';
import {
  checkNewSeries,
  DayOfWeek,
  expandOccurrences,
  findConflicts,
  partitionByConflict,
  SeriesPattern,
  selectCancellable,
} from './reservation-series';

const NOW = toBusinessInstant('2026-12-01', '00:00');

const pad = (value: number) => String(value).padStart(2, '0');

const localLabel = (instant: Date) => {
  const local = new TZDate(instant, BUSINESS_TZ);
  return `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())} ${pad(local.getHours())}:${pad(local.getMinutes())}`;
};

const pattern = (overrides: Partial<SeriesPattern> = {}): SeriesPattern => ({
  start: toBusinessInstant('2027-01-05', '14:00'),
  end: toBusinessInstant('2027-01-05', '15:00'),
  daysOfWeek: [DayOfWeek.TUE, DayOfWeek.THU],
  interval: 1,
  until: '2027-01-21',
  ...overrides,
});

describe('expandOccurrences', () => {
  it('semanal simples: terça e quinta por 3 semanas gera 6 ocorrências em ordem', () => {
    const occurrences = expandOccurrences(pattern());
    expect(occurrences.map((o) => localLabel(o.start))).toEqual([
      '2027-01-05 14:00',
      '2027-01-07 14:00',
      '2027-01-12 14:00',
      '2027-01-14 14:00',
      '2027-01-19 14:00',
      '2027-01-21 14:00',
    ]);
  });

  it('interval 2 pula as semanas ímpares', () => {
    const occurrences = expandOccurrences(
      pattern({ interval: 2, until: '2027-01-31' }),
    );
    expect(occurrences.map((o) => localLabel(o.start))).toEqual([
      '2027-01-05 14:00',
      '2027-01-07 14:00',
      '2027-01-19 14:00',
      '2027-01-21 14:00',
    ]);
  });

  it('until entra na série: existe uma ocorrência exatamente na data until', () => {
    const occurrences = expandOccurrences(
      pattern({ daysOfWeek: [DayOfWeek.TUE], until: '2027-01-19' }),
    );
    expect(localLabel(occurrences[occurrences.length - 1].start)).toBe(
      '2027-01-19 14:00',
    );
  });

  it('dias de daysOfWeek anteriores a start na primeira semana não entram', () => {
    const occurrences = expandOccurrences(
      pattern({
        start: toBusinessInstant('2027-01-07', '14:00'),
        end: toBusinessInstant('2027-01-07', '15:00'),
        until: '2027-01-14',
      }),
    );
    expect(occurrences.map((o) => localLabel(o.start))).toEqual([
      '2027-01-07 14:00',
      '2027-01-12 14:00',
      '2027-01-14 14:00',
    ]);
  });

  it('preserva o horário local de São Paulo em todas as ocorrências', () => {
    const occurrences = expandOccurrences(pattern({ until: '2027-02-28' }));
    expect(occurrences.length).toBeGreaterThan(1);
    for (const occurrence of occurrences) {
      const local = new TZDate(occurrence.start, BUSINESS_TZ);
      expect(`${pad(local.getHours())}:${pad(local.getMinutes())}`).toBe(
        '14:00',
      );
      expect(occurrence.end.getTime() - occurrence.start.getTime()).toBe(
        60 * 60 * 1000,
      );
    }
  });
});

describe('checkNewSeries', () => {
  it('devolve null para uma série válida', () => {
    expect(checkNewSeries(pattern(), NOW)).toBeNull();
  });

  it('START_NOT_IN_PATTERN quando o dia de start não está em daysOfWeek', () => {
    const violation = checkNewSeries(
      pattern({
        start: toBusinessInstant('2027-01-06', '14:00'),
        end: toBusinessInstant('2027-01-06', '15:00'),
      }),
      NOW,
    );
    expect(violation).toEqual({ kind: 'START_NOT_IN_PATTERN' });
  });

  it('SERIES_TOO_LONG acima de 12 semanas e passa com a última ocorrência a 84 dias', () => {
    const tooLong = checkNewSeries(
      pattern({ daysOfWeek: [DayOfWeek.TUE], until: '2027-04-06' }),
      NOW,
    );
    expect(tooLong).toEqual({ kind: 'SERIES_TOO_LONG' });

    const atLimit = checkNewSeries(
      pattern({ daysOfWeek: [DayOfWeek.TUE], until: '2027-03-30' }),
      NOW,
    );
    expect(atLimit).toBeNull();
  });

  it('SERIES_TOO_LONG acima de 50 ocorrências e passa com exatamente 50', () => {
    const weekdays = [
      DayOfWeek.MON,
      DayOfWeek.TUE,
      DayOfWeek.WED,
      DayOfWeek.THU,
      DayOfWeek.FRI,
    ];
    const monday = {
      start: toBusinessInstant('2027-01-04', '14:00'),
      end: toBusinessInstant('2027-01-04', '15:00'),
      daysOfWeek: weekdays,
    };

    const fifty = expandOccurrences(
      pattern({ ...monday, until: '2027-03-12' }),
    );
    expect(fifty).toHaveLength(50);
    expect(
      checkNewSeries(pattern({ ...monday, until: '2027-03-12' }), NOW),
    ).toBeNull();

    expect(
      checkNewSeries(pattern({ ...monday, until: '2027-03-16' }), NOW),
    ).toEqual({ kind: 'SERIES_TOO_LONG' });
  });

  it('INVALID_RANGE quando until é anterior à data de start', () => {
    expect(checkNewSeries(pattern({ until: '2027-01-04' }), NOW)).toEqual({
      kind: 'INVALID_RANGE',
    });
  });

  it('repassa a violação da primeira ocorrência: MISALIGNED', () => {
    const misaligned = checkNewSeries(
      pattern({
        start: new Date(
          toBusinessInstant('2027-01-05', '14:00').getTime() + 15 * 60 * 1000,
        ),
        end: new Date(
          toBusinessInstant('2027-01-05', '15:00').getTime() + 15 * 60 * 1000,
        ),
        daysOfWeek: [DayOfWeek.TUE],
      }),
      NOW,
    );
    expect(misaligned).toEqual({ kind: 'MISALIGNED' });
  });

  it('repassa a violação da primeira ocorrência: IN_THE_PAST', () => {
    const violation = checkNewSeries(
      pattern({
        start: toBusinessInstant('2026-11-03', '14:00'),
        end: toBusinessInstant('2026-11-03', '15:00'),
        daysOfWeek: [DayOfWeek.TUE],
        until: '2026-11-17',
      }),
      NOW,
    );
    expect(violation).toEqual({ kind: 'IN_THE_PAST' });
  });

  it('ordem das checagens: desalinhada e fora do padrão devolve MISALIGNED', () => {
    const violation = checkNewSeries(
      pattern({
        start: new Date(
          toBusinessInstant('2027-01-06', '14:00').getTime() + 15 * 60 * 1000,
        ),
        end: new Date(
          toBusinessInstant('2027-01-06', '15:00').getTime() + 15 * 60 * 1000,
        ),
        daysOfWeek: [DayOfWeek.TUE],
      }),
      NOW,
    );
    expect(violation).toEqual({ kind: 'MISALIGNED' });
  });
});

describe('findConflicts', () => {
  const occurrence = (startHour: number, endHour: number) => ({
    start: toBusinessInstant('2027-01-05', `${pad(startHour)}:00`),
    end: toBusinessInstant('2027-01-05', `${pad(endHour)}:00`),
  });
  const reservation = (
    startHour: number,
    endHour: number,
    status: 'CONFIRMED' | 'CANCELLED' = 'CONFIRMED',
  ) => ({
    startAt: toBusinessInstant('2027-01-05', `${pad(startHour)}:00`),
    endAt: toBusinessInstant('2027-01-05', `${pad(endHour)}:00`),
    status,
  });

  it('conta a ocorrência com sobreposição parcial', () => {
    const slot = occurrence(14, 16);
    const conflicts = findConflicts([slot], [reservation(15, 17)]);
    expect(conflicts).toEqual([slot]);
  });

  it('não conta reserva que só encosta na ocorrência', () => {
    const slot = occurrence(14, 15);
    expect(findConflicts([slot], [reservation(13, 14)])).toEqual([]);
    expect(findConflicts([slot], [reservation(15, 16)])).toEqual([]);
  });

  it('ignora reserva CANCELLED', () => {
    const slot = occurrence(14, 15);
    expect(findConflicts([slot], [reservation(14, 15, 'CANCELLED')])).toEqual(
      [],
    );
  });
});

describe('partitionByConflict', () => {
  const occurrence = (day: string) => ({
    start: toBusinessInstant(day, '14:00'),
    end: toBusinessInstant(day, '15:00'),
  });
  const first = occurrence('2027-01-05');
  const second = occurrence('2027-01-07');
  const third = occurrence('2027-01-12');
  const reservationOn = (slot: { start: Date; end: Date }) => ({
    startAt: slot.start,
    endAt: slot.end,
    status: 'CONFIRMED' as const,
  });

  it('nenhuma em conflito: todas livres, lista de conflitos vazia', () => {
    expect(partitionByConflict([first, second, third], [])).toEqual({
      free: [first, second, third],
      conflicts: [],
    });
  });

  it('algumas em conflito: separa livres e conflitos mantendo a ordem', () => {
    expect(
      partitionByConflict([first, second, third], [reservationOn(second)]),
    ).toEqual({ free: [first, third], conflicts: [second] });
  });

  it('todas em conflito: nenhuma livre', () => {
    expect(
      partitionByConflict(
        [first, second, third],
        [reservationOn(first), reservationOn(second), reservationOn(third)],
      ),
    ).toEqual({ free: [], conflicts: [first, second, third] });
  });

  it('reserva CANCELLED não torna a ocorrência em conflito', () => {
    expect(
      partitionByConflict(
        [first],
        [{ ...reservationOn(first), status: 'CANCELLED' as const }],
      ),
    ).toEqual({ free: [first], conflicts: [] });
  });
});

describe('selectCancellable', () => {
  const NOW_CANCEL = toBusinessInstant('2027-02-03', '12:00');

  const occurrence = (
    id: string,
    date: string,
    time: string,
    status: 'CONFIRMED' | 'CANCELLED' = 'CONFIRMED',
  ) => ({
    id,
    startAt: toBusinessInstant(date, time),
    status,
  });

  it('sem from pega só as futuras CONFIRMED', () => {
    const occurrences = [
      occurrence('passada', '2027-02-02', '14:00'),
      occurrence('futura', '2027-02-04', '14:00'),
      occurrence('futura-cancelada', '2027-02-09', '14:00', 'CANCELLED'),
      occurrence('outra-futura', '2027-02-16', '14:00'),
    ];

    const selected = selectCancellable(occurrences, NOW_CANCEL);
    expect(selected.map((o) => o.id)).toEqual(['futura', 'outra-futura']);
  });

  it('com from respeita o dia local de São Paulo: 08:00 do dia entra, 19:00 do dia anterior não', () => {
    const occurrences = [
      occurrence('dia-anterior-19h', '2027-02-08', '19:00'),
      occurrence('dia-from-08h', '2027-02-09', '08:00'),
      occurrence('dia-from-14h', '2027-02-09', '14:00'),
    ];

    const selected = selectCancellable(occurrences, NOW_CANCEL, '2027-02-09');
    expect(selected.map((o) => o.id)).toEqual(['dia-from-08h', 'dia-from-14h']);
  });

  it('já iniciada fica de fora, mesmo que esteja CONFIRMED e no dia de from', () => {
    const occurrences = [
      occurrence('ja-iniciada', '2027-02-03', '11:00'),
      occurrence('ainda-nao', '2027-02-03', '14:00'),
    ];

    expect(
      selectCancellable(occurrences, NOW_CANCEL, '2027-02-03').map((o) => o.id),
    ).toEqual(['ainda-nao']);
  });

  it('já cancelada fica de fora e a lista vazia devolve vazio', () => {
    const occurrences = [
      occurrence('cancelada', '2027-02-09', '14:00', 'CANCELLED'),
    ];

    expect(selectCancellable(occurrences, NOW_CANCEL)).toEqual([]);
    expect(selectCancellable([], NOW_CANCEL, '2027-02-09')).toEqual([]);
  });
});
