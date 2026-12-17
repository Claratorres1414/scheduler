import { TZDate } from '@date-fns/tz';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { closeTestApp, createTestApp } from '../../test/app';
import {
  createResource,
  createUser,
  db,
  resetDatabase,
} from '../../test/fixtures';
import { reservationMetrics } from '../telemetry/reservation-metrics';
import { BUSINESS_TZ } from './reservation-rules';

const ROOM_METRIC = { 'resource.type': 'ROOM' };
const EQUIPMENT_METRIC = { 'resource.type': 'EQUIPMENT' };
const WEEKDAY_CODES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const ALL_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const pad = (n: number) => String(n).padStart(2, '0');

/** Data local de São Paulo (`YYYY-MM-DD`), `daysFromToday` dias a partir de hoje. */
function dateFromToday(daysFromToday: number): string {
  const today = new TZDate(new Date(), BUSINESS_TZ);
  const day = new TZDate(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + daysFromToday,
    BUSINESS_TZ,
  );
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const shifted = new TZDate(year, month - 1, day + days, BUSINESS_TZ);
  return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(shifted.getDate())}`;
}

function weekdayOf(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const local = new TZDate(year, month - 1, day, BUSINESS_TZ);
  return WEEKDAY_CODES[local.getDay()];
}

/** Instante ISO (UTC, como a API devolve) de `hour:00` no dia local `date` (São Paulo). */
function at(date: string, hour: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const instant = new TZDate(year, month - 1, day, hour, 0, BUSINESS_TZ);
  return new Date(instant.getTime()).toISOString();
}

/** Primeiro dia com o código `code` a partir de `daysFromToday`. */
function nextOn(code: string, daysFromToday = 2): string {
  for (let offset = 0; offset < 7; offset++) {
    const date = dateFromToday(daysFromToday + offset);
    if (weekdayOf(date) === code) return date;
  }
  throw new Error(`nenhum dia ${code} encontrado`);
}

/** Série terça e quinta, 14:00–15:00, de 3 semanas (6 ocorrências). */
function tueThuBody(resourceId: string, startDate = nextOn('TUE')) {
  return {
    resourceId,
    start: at(startDate, 14),
    end: at(startDate, 15),
    recurrence: {
      daysOfWeek: ['TUE', 'THU'],
      until: addDays(startDate, 16),
    },
  };
}

/** Soma os valores passados a um contador espiado. */
function totalAdded(spy: { mock: { calls: unknown[][] } }): number {
  return spy.mock.calls.reduce((sum, call) => sum + (call[0] as number), 0);
}

describe('reservas recorrentes (série semanal)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(app);
  });

  beforeEach(async () => {
    await resetDatabase();
    vi.restoreAllMocks();
  });

  describe('POST /api/reservations com recurrence', () => {
    it('série livre responde 201 com o formato da série e grava as ocorrências com seriesId', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');
      const body = tueThuBody(room.id, startDate);

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(body)
        .expect(201);

      expect(res.body).toMatchObject({
        id: expect.any(String),
        resource: { id: room.id, type: 'ROOM' },
        user: { id: user.id },
        daysOfWeek: ['TUE', 'THU'],
        interval: 1,
        until: addDays(startDate, 16),
        skipped: [],
      });
      expect(
        res.body.reservations.map((r: { start: string }) => r.start),
      ).toEqual([0, 2, 7, 9, 14, 16].map((n) => at(addDays(startDate, n), 14)));
      expect(
        res.body.reservations.every(
          (r: { seriesId: string }) => r.seriesId === res.body.id,
        ),
      ).toBe(true);

      const rows = await db.reservation.findMany({
        where: { seriesId: res.body.id },
      });
      expect(rows).toHaveLength(6);
      expect(await db.reservationSeries.count()).toBe(1);
    });

    it('a mesma série de novo responde 409 SERIES_CONFLICT com as 6 ocorrências em conflits e nada novo gravado', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const body = tueThuBody(room.id);
      await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(body)
        .expect(201);

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(body);

      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({
        statusCode: 409,
        message: 'One or more occurrences overlap a confirmed reservation',
      });
      expect(res.body.conflicts).toHaveLength(6);
      expect(await db.reservationSeries.count()).toBe(1);
      expect(await db.reservation.count()).toBe(6);
    });

    it('série com 1 ocorrência em conflito responde 409 com conflicts de 1 item e não grava nada', async () => {
      const owner = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');
      const clashDate = addDays(startDate, 2);
      await db.reservation.create({
        data: {
          resourceId: room.id,
          userId: owner.id,
          startAt: new Date(at(clashDate, 14)),
          endAt: new Date(at(clashDate, 15)),
        },
      });
      const user = await createUser();

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(tueThuBody(room.id, startDate));

      expect(res.status).toBe(409);
      expect(res.body.message).toBe(
        'One or more occurrences overlap a confirmed reservation',
      );
      expect(res.body.conflicts).toEqual([
        { start: at(clashDate, 14), end: at(clashDate, 15) },
      ]);
      expect(await db.reservationSeries.count()).toBe(0);
      expect(await db.reservation.count()).toBe(1);
    });

    it('reserva avulsa em conflito continua com a mensagem de CONFLICT e sem conflicts', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');
      await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(tueThuBody(room.id, startDate))
        .expect(201);

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          resourceId: room.id,
          start: at(addDays(startDate, 7), 14),
          end: at(addDays(startDate, 7), 15),
        });

      expect(res.status).toBe(409);
      expect(res.body.message).toBe(
        'Resource already booked for this time range',
      );
      expect(res.body).not.toHaveProperty('conflicts');
    });

    it('série de EQUIPMENT responde 201', async () => {
      const user = await createUser();
      const equipment = await createResource('EQUIPMENT');

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(tueThuBody(equipment.id))
        .expect(201);

      expect(res.body.resource).toMatchObject({
        id: equipment.id,
        type: 'EQUIPMENT',
      });
      expect(res.body.reservations).toHaveLength(6);
    });

    it('sem recurrence continua criando reserva avulsa com seriesId null', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          resourceId: room.id,
          start: at(nextOn('TUE'), 14),
          end: at(nextOn('TUE'), 15),
        })
        .expect(201);

      expect(res.body).toHaveProperty('seriesId', null);
      expect(await db.reservationSeries.count()).toBe(0);
    });
  });

  describe('corpo inválido de recurrence responde 400', () => {
    const invalid: [string, Record<string, unknown>][] = [
      ['daysOfWeek vazio', { daysOfWeek: [] }],
      ['daysOfWeek repetido', { daysOfWeek: ['TUE', 'TUE'] }],
      ['dia da semana inexistente', { daysOfWeek: ['XYZ'] }],
      ['interval 0', { interval: 0 }],
      ['interval 5', { interval: 5 }],
      ['until em formato brasileiro', { until: '30/03/2027' }],
      ['skipConflicts como texto', { skipConflicts: 'sim' }],
    ];

    it.each(invalid)('%s', async (_label, override) => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const body = tueThuBody(room.id);

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({ ...body, recurrence: { ...body.recurrence, ...override } });

      expect(res.status).toBe(400);
      expect(await db.reservationSeries.count()).toBe(0);
    });
  });

  describe('violações de série', () => {
    it('START_NOT_IN_PATTERN responde 400 quando o dia de start não está nos dias escolhidos', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const wednesday = nextOn('WED');

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          resourceId: room.id,
          start: at(wednesday, 14),
          end: at(wednesday, 15),
          recurrence: {
            daysOfWeek: ['TUE', 'THU'],
            until: addDays(wednesday, 16),
          },
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe(
        'start must fall on one of the selected days of the week',
      );
    });

    it('SERIES_TOO_LONG responde 400 quando a última ocorrência passa de 12 semanas', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          ...tueThuBody(room.id, startDate),
          recurrence: {
            daysOfWeek: ['TUE', 'THU'],
            until: addDays(startDate, 91),
          },
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe(
        'Recurring series cannot exceed 12 weeks or 50 occurrences',
      );
    });

    it('SERIES_TOO_LONG responde 400 quando a série passa de 50 ocorrências', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          ...tueThuBody(room.id, startDate),
          recurrence: {
            daysOfWeek: ALL_DAYS,
            until: addDays(startDate, 83),
          },
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe(
        'Recurring series cannot exceed 12 weeks or 50 occurrences',
      );
    });

    it('INVALID_RANGE responde 400 quando until é anterior ao start', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          ...tueThuBody(room.id, startDate),
          recurrence: {
            daysOfWeek: ['TUE', 'THU'],
            until: addDays(startDate, -1),
          },
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe('end must be after start');
    });

    it('IN_THE_PAST responde 422 quando a primeira ocorrência já passou', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const yesterday = dateFromToday(-1);

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          resourceId: room.id,
          start: at(yesterday, 14),
          end: at(yesterday, 15),
          recurrence: {
            daysOfWeek: [weekdayOf(yesterday)],
            until: yesterday,
          },
        });

      expect(res.status).toBe(422);
    });

    it('recurso inexistente responde 404', async () => {
      const user = await createUser();

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(tueThuBody('00000000-0000-4000-8000-000000000000'));

      expect(res.status).toBe(404);
      expect(res.body.message).toBe('Resource not found');
    });
  });

  describe('métricas por ocorrência', () => {
    it('série de 6 soma 6 em created e +1 em series_created', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const createdSpy = vi.spyOn(reservationMetrics.created, 'add');
      const seriesSpy = vi.spyOn(reservationMetrics.seriesCreated, 'add');

      await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(tueThuBody(room.id))
        .expect(201);

      expect(totalAdded(createdSpy)).toBe(6);
      expect(createdSpy).toHaveBeenCalledWith(6, ROOM_METRIC);
      expect(seriesSpy).toHaveBeenCalledTimes(1);
      expect(seriesSpy).toHaveBeenCalledWith(1, ROOM_METRIC);
    });

    it('409 com 6 conflitos soma 6 em conflicts', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const body = tueThuBody(room.id);
      await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(body)
        .expect(201);
      const conflictsSpy = vi.spyOn(reservationMetrics.conflicts, 'add');

      await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(body)
        .expect(409);

      expect(totalAdded(conflictsSpy)).toBe(6);
      expect(conflictsSpy).toHaveBeenCalledWith(6, ROOM_METRIC);
    });

    it('série de EQUIPMENT usa o resource.type EQUIPMENT', async () => {
      const user = await createUser();
      const equipment = await createResource('EQUIPMENT');
      const createdSpy = vi.spyOn(reservationMetrics.created, 'add');

      await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(tueThuBody(equipment.id))
        .expect(201);

      expect(createdSpy).toHaveBeenCalledWith(6, EQUIPMENT_METRIC);
    });
  });

  describe('skipConflicts: cria só as ocorrências livres', () => {
    /** Reserva avulsa de outro usuário ocupando a data (14:00–15:00). */
    async function bookSlot(resourceId: string, date: string) {
      const other = await createUser();
      await db.reservation.create({
        data: {
          resourceId,
          userId: other.id,
          startAt: new Date(at(date, 14)),
          endAt: new Date(at(date, 15)),
        },
      });
    }

    const withSkip = (body: ReturnType<typeof tueThuBody>) => ({
      ...body,
      recurrence: { ...body.recurrence, skipConflicts: true },
    });

    it('1 conflito: responde 201, grava 5 ocorrências e devolve a data pulada em skipped', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');
      const clashDate = addDays(startDate, 2);
      await bookSlot(room.id, clashDate);

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(withSkip(tueThuBody(room.id, startDate)))
        .expect(201);

      expect(
        res.body.reservations.map((r: { start: string }) => r.start),
      ).toEqual([0, 7, 9, 14, 16].map((n) => at(addDays(startDate, n), 14)));
      expect(res.body.skipped).toEqual([
        {
          start: at(clashDate, 14),
          end: at(clashDate, 15),
          reason: 'CONFLICT',
        },
      ]);
      expect(await db.reservationSeries.count()).toBe(1);
      expect(
        await db.reservation.count({ where: { seriesId: res.body.id } }),
      ).toBe(5);
    });

    it('as ocorrências gravadas aparecem em GET /api/me/reservations com seriesId', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');
      const clashDate = addDays(startDate, 2);
      await bookSlot(room.id, clashDate);

      const created = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(withSkip(tueThuBody(room.id, startDate)))
        .expect(201);

      const mine = await request(app.getHttpServer())
        .get('/api/me/reservations?scope=upcoming')
        .set('X-User-Id', user.id)
        .expect(200);

      const fromSeries = mine.body.filter(
        (r: { seriesId: string | null }) => r.seriesId === created.body.id,
      );
      expect(fromSeries).toHaveLength(5);
      expect(fromSeries.map((r: { start: string }) => r.start).sort()).toEqual(
        [0, 7, 9, 14, 16].map((n) => at(addDays(startDate, n), 14)),
      );
    });

    it('todas em conflito: responde 409 com conflicts de todas e não grava série nem reserva', async () => {
      const owner = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');
      await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', owner.id)
        .send(tueThuBody(room.id, startDate))
        .expect(201);
      const user = await createUser();

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(withSkip(tueThuBody(room.id, startDate)));

      expect(res.status).toBe(409);
      expect(res.body.message).toBe(
        'One or more occurrences overlap a confirmed reservation',
      );
      expect(res.body.conflicts).toHaveLength(6);
      expect(await db.reservationSeries.count()).toBe(1);
      expect(await db.reservation.count()).toBe(6);
    });

    it('skipConflicts false explícito mantém o tudo ou nada: 409 e nada gravado', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');
      const clashDate = addDays(startDate, 2);
      await bookSlot(room.id, clashDate);

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          ...tueThuBody(room.id, startDate),
          recurrence: {
            daysOfWeek: ['TUE', 'THU'],
            until: addDays(startDate, 16),
            skipConflicts: false,
          },
        });

      expect(res.status).toBe(409);
      expect(res.body.conflicts).toHaveLength(1);
      expect(await db.reservationSeries.count()).toBe(0);
    });

    describe('métricas com skipConflicts', () => {
      it('1 conflito: created +5, conflicts +1 e series_created +1', async () => {
        const user = await createUser();
        const room = await createResource('ROOM');
        const startDate = nextOn('TUE');
        await bookSlot(room.id, addDays(startDate, 2));
        const createdSpy = vi.spyOn(reservationMetrics.created, 'add');
        const conflictsSpy = vi.spyOn(reservationMetrics.conflicts, 'add');
        const seriesSpy = vi.spyOn(reservationMetrics.seriesCreated, 'add');

        await request(app.getHttpServer())
          .post('/api/reservations')
          .set('X-User-Id', user.id)
          .send(withSkip(tueThuBody(room.id, startDate)))
          .expect(201);

        expect(totalAdded(createdSpy)).toBe(5);
        expect(createdSpy).toHaveBeenCalledWith(5, ROOM_METRIC);
        expect(totalAdded(conflictsSpy)).toBe(1);
        expect(conflictsSpy).toHaveBeenCalledWith(1, ROOM_METRIC);
        expect(seriesSpy).toHaveBeenCalledTimes(1);
        expect(seriesSpy).toHaveBeenCalledWith(1, ROOM_METRIC);
      });

      it('todas em conflito: conflicts +6 e nada de created nem series_created', async () => {
        const owner = await createUser();
        const room = await createResource('ROOM');
        const startDate = nextOn('TUE');
        await request(app.getHttpServer())
          .post('/api/reservations')
          .set('X-User-Id', owner.id)
          .send(tueThuBody(room.id, startDate))
          .expect(201);
        const user = await createUser();
        const createdSpy = vi.spyOn(reservationMetrics.created, 'add');
        const conflictsSpy = vi.spyOn(reservationMetrics.conflicts, 'add');
        const seriesSpy = vi.spyOn(reservationMetrics.seriesCreated, 'add');

        await request(app.getHttpServer())
          .post('/api/reservations')
          .set('X-User-Id', user.id)
          .send(withSkip(tueThuBody(room.id, startDate)))
          .expect(409);

        expect(totalAdded(conflictsSpy)).toBe(6);
        expect(conflictsSpy).toHaveBeenCalledWith(6, ROOM_METRIC);
        expect(createdSpy).not.toHaveBeenCalled();
        expect(seriesSpy).not.toHaveBeenCalled();
      });
    });
  });

  describe('POST /api/reservations/series/:id/cancel', () => {
    type SeriesResponse = {
      id: string;
      reservations: {
        id: string;
        start: string;
        status: string;
        cancelledAt: string | null;
      }[];
      skipped: unknown[];
    };

    /** Cria a série terça e quinta de 6 ocorrências e devolve a resposta. */
    async function createSeries(
      userId: string,
      resourceId: string,
      startDate = nextOn('TUE'),
    ): Promise<SeriesResponse> {
      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', userId)
        .send(tueThuBody(resourceId, startDate))
        .expect(201);
      return res.body;
    }

    const cancelSeries = (userId: string, seriesId: string, query = '') =>
      request(app.getHttpServer())
        .post(`/api/reservations/series/${seriesId}/cancel${query}`)
        .set('X-User-Id', userId);

    it('com from cancela só as ocorrências a partir da data e responde 200 com as 6', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');
      const series = await createSeries(user.id, room.id, startDate);
      const from = addDays(startDate, 7);

      const res = await cancelSeries(
        user.id,
        series.id,
        `?from=${from}`,
      ).expect(200);

      expect(res.body.id).toBe(series.id);
      expect(res.body.skipped).toEqual([]);
      expect(res.body.reservations).toHaveLength(6);
      const statuses = res.body.reservations.map(
        (r: { start: string; status: string; cancelledAt: string | null }) => ({
          start: r.start,
          status: r.status,
          cancelled: r.cancelledAt !== null,
        }),
      );
      expect(statuses).toEqual([
        { start: at(startDate, 14), status: 'CONFIRMED', cancelled: false },
        {
          start: at(addDays(startDate, 2), 14),
          status: 'CONFIRMED',
          cancelled: false,
        },
        {
          start: at(addDays(startDate, 7), 14),
          status: 'CANCELLED',
          cancelled: true,
        },
        {
          start: at(addDays(startDate, 9), 14),
          status: 'CANCELLED',
          cancelled: true,
        },
        {
          start: at(addDays(startDate, 14), 14),
          status: 'CANCELLED',
          cancelled: true,
        },
        {
          start: at(addDays(startDate, 16), 14),
          status: 'CANCELLED',
          cancelled: true,
        },
      ]);
    });

    it('sem from cancela todas as futuras e a resposta traz as 6 em ordem', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const series = await createSeries(user.id, room.id);

      const res = await cancelSeries(user.id, series.id).expect(200);

      expect(res.body.reservations).toHaveLength(6);
      const occurrences: SeriesResponse['reservations'] = res.body.reservations;
      expect(occurrences.map((r) => r.start)).toEqual(
        series.reservations.map((r) => r.start),
      );
      expect(occurrences.every((r) => r.status === 'CANCELLED')).toBe(true);
      expect(occurrences.every((r) => r.cancelledAt !== null)).toBe(true);
      expect(
        await db.reservation.count({ where: { status: 'CANCELLED' } }),
      ).toBe(6);
    });

    it('ocorrência que já começou não muda', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const series = await createSeries(user.id, room.id);
      const started = series.reservations[0];
      const yesterday = dateFromToday(-1);
      await db.reservation.update({
        where: { id: started.id },
        data: {
          startAt: new Date(at(yesterday, 14)),
          endAt: new Date(at(yesterday, 15)),
        },
      });

      const res = await cancelSeries(user.id, series.id).expect(200);

      const first = res.body.reservations.find(
        (r: { id: string }) => r.id === started.id,
      );
      expect(first.status).toBe('CONFIRMED');
      expect(first.cancelledAt).toBeNull();
      expect(
        res.body.reservations.filter(
          (r: { status: string }) => r.status === 'CANCELLED',
        ),
      ).toHaveLength(5);
    });

    it('ocorrência já cancelada mantém o cancelledAt original', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const series = await createSeries(user.id, room.id);
      const single = series.reservations[1];
      const earlier = await request(app.getHttpServer())
        .post(`/api/reservations/${single.id}/cancel`)
        .set('X-User-Id', user.id)
        .expect(200);

      const res = await cancelSeries(user.id, series.id).expect(200);

      const again = res.body.reservations.find(
        (r: { id: string }) => r.id === single.id,
      );
      expect(again.cancelledAt).toBe(earlier.body.cancelledAt);
    });

    it('repetir a chamada responde 200 com a série inalterada e não soma métricas', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const series = await createSeries(user.id, room.id);
      const first = await cancelSeries(user.id, series.id).expect(200);
      const cancelledSpy = vi.spyOn(reservationMetrics.cancelled, 'add');

      const second = await cancelSeries(user.id, series.id).expect(200);

      expect(second.body.reservations).toEqual(first.body.reservations);
      expect(totalAdded(cancelledSpy)).toBe(0);
    });

    it('outro usuário recebe 403 e nada muda', async () => {
      const owner = await createUser();
      const other = await createUser();
      const room = await createResource('ROOM');
      const series = await createSeries(owner.id, room.id);

      const res = await cancelSeries(other.id, series.id).expect(403);

      expect(res.body.message).toBe(
        'Only the owner can cancel this reservation',
      );
      expect(
        await db.reservation.count({ where: { status: 'CANCELLED' } }),
      ).toBe(0);
    });

    it('UUID inexistente responde 404 Series not found', async () => {
      const user = await createUser();

      const res = await cancelSeries(
        user.id,
        '00000000-0000-4000-8000-000000000000',
      ).expect(404);

      expect(res.body.message).toBe('Series not found');
    });

    it('id que não é UUID responde 400', async () => {
      const user = await createUser();

      await cancelSeries(user.id, 'nao-e-uuid').expect(400);
    });

    it('from em formato brasileiro responde 400 e nada muda', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const series = await createSeries(user.id, room.id);

      await cancelSeries(user.id, series.id, '?from=09/02/2027').expect(400);

      expect(
        await db.reservation.count({ where: { status: 'CANCELLED' } }),
      ).toBe(0);
    });

    it('POST /api/reservations/<ocorrência>/cancel cancela só ela', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const series = await createSeries(user.id, room.id);
      const single = series.reservations[2];

      await request(app.getHttpServer())
        .post(`/api/reservations/${single.id}/cancel`)
        .set('X-User-Id', user.id)
        .expect(200);

      const cancelled = await db.reservation.findMany({
        where: { status: 'CANCELLED' },
      });
      expect(cancelled.map((r) => r.id)).toEqual([single.id]);
    });

    it('cancelled soma o número de ocorrências canceladas (com from)', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');
      const series = await createSeries(user.id, room.id, startDate);
      const cancelledSpy = vi.spyOn(reservationMetrics.cancelled, 'add');

      await cancelSeries(
        user.id,
        series.id,
        `?from=${addDays(startDate, 7)}`,
      ).expect(200);

      expect(totalAdded(cancelledSpy)).toBe(4);
      expect(cancelledSpy).toHaveBeenCalledWith(4, ROOM_METRIC);
    });
  });

  describe('prévia com dryRun=true', () => {
    const PREVIEW = '/api/reservations?dryRun=true';
    const onlyStartAndEnd = (item: object) =>
      Object.keys(item).sort().join(',') === 'end,start';

    it('série livre responde 200 com id null e ocorrências só com start e end, sem gravar nada', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');

      const before = await request(app.getHttpServer())
        .get('/api/me/reservations?scope=upcoming')
        .set('X-User-Id', user.id)
        .expect(200);

      const res = await request(app.getHttpServer())
        .post(PREVIEW)
        .set('X-User-Id', user.id)
        .send(tueThuBody(room.id, startDate))
        .expect(200);

      expect(res.body).toMatchObject({
        id: null,
        resource: { id: room.id, type: 'ROOM' },
        user: { id: user.id },
        daysOfWeek: ['TUE', 'THU'],
        interval: 1,
        until: addDays(startDate, 16),
        skipped: [],
      });
      expect(res.body.reservations).toEqual(
        [0, 2, 7, 9, 14, 16].map((n) => ({
          start: at(addDays(startDate, n), 14),
          end: at(addDays(startDate, n), 15),
        })),
      );
      expect(res.body.reservations.every(onlyStartAndEnd)).toBe(true);

      const after = await request(app.getHttpServer())
        .get('/api/me/reservations?scope=upcoming')
        .set('X-User-Id', user.id)
        .expect(200);
      expect(after.body).toEqual(before.body);
      expect(await db.reservation.count()).toBe(0);
      expect(await db.reservationSeries.count()).toBe(0);
    });

    it.each([false, true])(
      'com 1 data em conflito responde 200 com ela em skipped (skipConflicts %s)',
      async (skipConflicts) => {
        const owner = await createUser();
        const room = await createResource('ROOM');
        const startDate = nextOn('TUE');
        const clashDate = addDays(startDate, 2);
        await db.reservation.create({
          data: {
            resourceId: room.id,
            userId: owner.id,
            startAt: new Date(at(clashDate, 14)),
            endAt: new Date(at(clashDate, 15)),
          },
        });
        const user = await createUser();
        const body = tueThuBody(room.id, startDate);

        const res = await request(app.getHttpServer())
          .post(PREVIEW)
          .set('X-User-Id', user.id)
          .send({ ...body, recurrence: { ...body.recurrence, skipConflicts } })
          .expect(200);

        expect(res.body.id).toBeNull();
        expect(res.body.reservations).toHaveLength(5);
        expect(res.body.reservations).not.toContainEqual({
          start: at(clashDate, 14),
          end: at(clashDate, 15),
        });
        expect(res.body.skipped).toEqual([
          {
            start: at(clashDate, 14),
            end: at(clashDate, 15),
            reason: 'CONFLICT',
          },
        ]);
        expect(await db.reservation.count()).toBe(1);
        expect(await db.reservationSeries.count()).toBe(0);
      },
    );

    it('com todas as datas em conflito responde 200 com reservations vazio', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const body = tueThuBody(room.id);
      await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(body)
        .expect(201);

      const res = await request(app.getHttpServer())
        .post(PREVIEW)
        .set('X-User-Id', user.id)
        .send(body)
        .expect(200);

      expect(res.body.id).toBeNull();
      expect(res.body.reservations).toEqual([]);
      expect(res.body.skipped).toHaveLength(6);
      expect(
        res.body.skipped.every(
          (s: { reason: string }) => s.reason === 'CONFLICT',
        ),
      ).toBe(true);
      expect(await db.reservation.count()).toBe(6);
      expect(await db.reservationSeries.count()).toBe(1);
    });

    it('dryRun=true sem recurrence responde 400 e não grava nada', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');

      const res = await request(app.getHttpServer())
        .post(PREVIEW)
        .set('X-User-Id', user.id)
        .send({
          resourceId: room.id,
          start: at(startDate, 14),
          end: at(startDate, 15),
        });

      expect(res.status).toBe(400);
      expect(await db.reservation.count()).toBe(0);
    });

    it('violação de série na prévia responde 400 (START_NOT_IN_PATTERN)', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const wednesday = nextOn('WED');

      const res = await request(app.getHttpServer())
        .post(PREVIEW)
        .set('X-User-Id', user.id)
        .send({
          resourceId: room.id,
          start: at(wednesday, 14),
          end: at(wednesday, 15),
          recurrence: {
            daysOfWeek: ['TUE', 'THU'],
            until: addDays(wednesday, 16),
          },
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe(
        'start must fall on one of the selected days of the week',
      );
    });

    it('dryRun com valor que não é booleano responde 400', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');

      const res = await request(app.getHttpServer())
        .post('/api/reservations?dryRun=talvez')
        .set('X-User-Id', user.id)
        .send(tueThuBody(room.id));

      expect(res.status).toBe(400);
      expect(await db.reservationSeries.count()).toBe(0);
    });

    it('dryRun=false cria a série como quando o parâmetro não é enviado', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');

      await request(app.getHttpServer())
        .post('/api/reservations?dryRun=false')
        .set('X-User-Id', user.id)
        .send(tueThuBody(room.id))
        .expect(201);

      expect(await db.reservationSeries.count()).toBe(1);
      expect(await db.reservation.count()).toBe(6);
    });

    it('a prévia, com ou sem conflito, não registra métricas', async () => {
      const owner = await createUser();
      const user = await createUser();
      const room = await createResource('ROOM');
      const startDate = nextOn('TUE');
      await db.reservation.create({
        data: {
          resourceId: room.id,
          userId: owner.id,
          startAt: new Date(at(addDays(startDate, 2), 14)),
          endAt: new Date(at(addDays(startDate, 2), 15)),
        },
      });
      const createdSpy = vi.spyOn(reservationMetrics.created, 'add');
      const conflictsSpy = vi.spyOn(reservationMetrics.conflicts, 'add');
      const seriesSpy = vi.spyOn(reservationMetrics.seriesCreated, 'add');

      await request(app.getHttpServer())
        .post(PREVIEW)
        .set('X-User-Id', user.id)
        .send(tueThuBody(room.id, startDate))
        .expect(200);
      await request(app.getHttpServer())
        .post(PREVIEW)
        .set('X-User-Id', user.id)
        .send(tueThuBody(room.id, addDays(startDate, 28)))
        .expect(200);

      expect(createdSpy).not.toHaveBeenCalled();
      expect(conflictsSpy).not.toHaveBeenCalled();
      expect(seriesSpy).not.toHaveBeenCalled();
    });

    it('/api/docs documenta o query dryRun e a resposta 200 da prévia', () => {
      const document = SwaggerModule.createDocument(
        app,
        new DocumentBuilder().build(),
      );
      const post = document.paths['/api/reservations']?.post;

      expect(post?.parameters).toContainEqual(
        expect.objectContaining({ name: 'dryRun', in: 'query' }),
      );
      expect(post?.responses).toHaveProperty('200');
    });
  });
});
