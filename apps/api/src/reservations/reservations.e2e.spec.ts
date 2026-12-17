import { TZDate } from '@date-fns/tz';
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
  localInstant,
  resetDatabase,
} from '../../test/fixtures';
import { reservationMetrics } from '../telemetry/reservation-metrics';
import { BUSINESS_TZ } from './reservation-rules';

const ROOM_METRIC = { 'resource.type': 'ROOM' };

describe('reservações (caracterização da API)', () => {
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

  describe('POST /api/reservations', () => {
    it('cria a reserva e responde 201', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const start = localInstant(7, 14);
      const end = localInstant(7, 15);

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({ resourceId: room.id, start, end });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        resource: { id: room.id, type: 'ROOM' },
        user: { id: user.id },
        status: 'CONFIRMED',
      });
      expect(new Date(res.body.start).getTime()).toBe(
        new Date(start).getTime(),
      );
      expect(new Date(res.body.end).getTime()).toBe(new Date(end).getTime());
    });

    it('horário já reservado responde 409 com statusCode, error, message e traceId', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const body = {
        resourceId: room.id,
        start: localInstant(7, 14),
        end: localInstant(7, 15),
      };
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
        error: 'Conflict',
        message: 'Resource already booked for this time range',
      });
      expect(res.body).toHaveProperty('traceId');
    });

    it('horário desalinhado de 30 minutos responde 400', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          resourceId: room.id,
          start: localInstant(7, 14, 15),
          end: localInstant(7, 15, 15),
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe(
        'start and end must be aligned to 30-minute slots',
      );
    });

    it('horário no passado responde 422', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          resourceId: room.id,
          start: localInstant(-1, 14),
          end: localInstant(-1, 15),
        });

      expect(res.status).toBe(422);
    });

    it('recurso inexistente responde 404', async () => {
      const user = await createUser();

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          resourceId: '00000000-0000-4000-8000-000000000000',
          start: localInstant(7, 14),
          end: localInstant(7, 15),
        });

      expect(res.status).toBe(404);
    });

    it('sem X-User-Id responde 401 pelo UserGuard', async () => {
      const room = await createResource('ROOM');

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .send({
          resourceId: room.id,
          start: localInstant(7, 14),
          end: localInstant(7, 15),
        });

      expect(res.status).toBe(401);
    });

    it('incrementa created ao criar e conflicts ao recusar por sobreposição, com +1', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      const body = {
        resourceId: room.id,
        start: localInstant(7, 16),
        end: localInstant(7, 17),
      };
      const createdSpy = vi.spyOn(reservationMetrics.created, 'add');
      const conflictsSpy = vi.spyOn(reservationMetrics.conflicts, 'add');

      await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(body)
        .expect(201);
      expect(createdSpy).toHaveBeenCalledTimes(1);
      expect(createdSpy).toHaveBeenCalledWith(1, ROOM_METRIC);
      expect(conflictsSpy).not.toHaveBeenCalled();

      await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send(body)
        .expect(409);
      expect(conflictsSpy).toHaveBeenCalledTimes(1);
      expect(conflictsSpy).toHaveBeenCalledWith(1, ROOM_METRIC);
      expect(createdSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('seriesId nas respostas de reserva avulsa', () => {
    function localDate(daysFromToday: number): string {
      const today = new TZDate(new Date(), BUSINESS_TZ);
      const day = new TZDate(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() + daysFromToday,
        BUSINESS_TZ,
      );
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
    }

    it('POST /api/reservations traz seriesId null', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');

      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          resourceId: room.id,
          start: localInstant(7, 14),
          end: localInstant(7, 15),
        })
        .expect(201);

      expect(res.body).toHaveProperty('seriesId', null);
    });

    it('GET /api/me/reservations traz seriesId null em cada item', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          resourceId: room.id,
          start: localInstant(7, 14),
          end: localInstant(7, 15),
        })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get('/api/me/reservations?scope=upcoming')
        .set('X-User-Id', user.id)
        .expect(200);

      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toHaveProperty('seriesId', null);
    });

    it('GET /api/resources/:id/reservations traz seriesId null em cada item', async () => {
      const user = await createUser();
      const room = await createResource('ROOM');
      await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', user.id)
        .send({
          resourceId: room.id,
          start: localInstant(7, 14),
          end: localInstant(7, 15),
        })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get(`/api/resources/${room.id}/reservations?date=${localDate(7)}`)
        .set('X-User-Id', user.id)
        .expect(200);

      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toHaveProperty('seriesId', null);
    });
  });

  describe('POST /api/reservations/:id/cancel', () => {
    async function bookRoom() {
      const owner = await createUser();
      const room = await createResource('ROOM');
      const res = await request(app.getHttpServer())
        .post('/api/reservations')
        .set('X-User-Id', owner.id)
        .send({
          resourceId: room.id,
          start: localInstant(7, 10),
          end: localInstant(7, 11),
        })
        .expect(201);
      return { owner, reservationId: res.body.id as string };
    }

    it('o dono cancela e responde 200 com status CANCELLED', async () => {
      const { owner, reservationId } = await bookRoom();

      const res = await request(app.getHttpServer())
        .post(`/api/reservations/${reservationId}/cancel`)
        .set('X-User-Id', owner.id);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: reservationId,
        status: 'CANCELLED',
      });
      expect(res.body.cancelledAt).not.toBeNull();
    });

    it('outro usuário responde 403', async () => {
      const { reservationId } = await bookRoom();
      const stranger = await createUser();

      const res = await request(app.getHttpServer())
        .post(`/api/reservations/${reservationId}/cancel`)
        .set('X-User-Id', stranger.id);

      expect(res.status).toBe(403);
    });

    it('cancelar de novo responde 422', async () => {
      const { owner, reservationId } = await bookRoom();
      await request(app.getHttpServer())
        .post(`/api/reservations/${reservationId}/cancel`)
        .set('X-User-Id', owner.id)
        .expect(200);

      const res = await request(app.getHttpServer())
        .post(`/api/reservations/${reservationId}/cancel`)
        .set('X-User-Id', owner.id);

      expect(res.status).toBe(422);
    });

    it('incrementa cancelled com +1 ao cancelar', async () => {
      const { owner, reservationId } = await bookRoom();
      const cancelledSpy = vi.spyOn(reservationMetrics.cancelled, 'add');

      await request(app.getHttpServer())
        .post(`/api/reservations/${reservationId}/cancel`)
        .set('X-User-Id', owner.id)
        .expect(200);

      expect(cancelledSpy).toHaveBeenCalledTimes(1);
      expect(cancelledSpy).toHaveBeenCalledWith(1, ROOM_METRIC);
    });
  });
});
