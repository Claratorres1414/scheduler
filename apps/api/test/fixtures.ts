import { TZDate } from '@date-fns/tz';
import { randomUUID } from 'node:crypto';
import { BUSINESS_TZ } from '../src/reservations/reservation-rules';
import { PrismaService } from '../src/prisma.service';
import type {
  Resource,
  ResourceType,
  User,
} from '../src/generated/prisma/client';

export const db = new PrismaService();

export async function disconnectDb(): Promise<void> {
  await db.$disconnect();
}

/** Apaga tudo que os testes criam. Ao acrescentar tabelas, inclua-as aqui antes de User e Resource. */
export async function resetDatabase(): Promise<void> {
  await db.reservation.deleteMany();
  await db.reservationSeries.deleteMany();
  await db.user.deleteMany();
  await db.resource.deleteMany();
}

export function createUser(overrides: Partial<User> = {}): Promise<User> {
  const id = randomUUID();
  return db.user.create({
    data: {
      name: `Usuário ${id.slice(0, 8)}`,
      email: `user-${id}@example.com`,
      ...overrides,
    },
  });
}

export function createResource(
  type: ResourceType = 'ROOM',
  overrides: Partial<Resource> = {},
): Promise<Resource> {
  const id = randomUUID();
  return db.resource.create({
    data: {
      type,
      name: `${type === 'ROOM' ? 'Sala' : 'Equipamento'} ${id.slice(0, 8)}`,
      capacity: type === 'ROOM' ? 8 : null,
      ...overrides,
    },
  });
}

/**
 * Instante ISO (com `Z`) de `hour:minute` no dia local de São Paulo,
 * `daysFromToday` dias a partir de hoje (negativo = passado).
 */
export function localInstant(
  daysFromToday: number,
  hour: number,
  minute = 0,
): string {
  const today = new TZDate(new Date(), BUSINESS_TZ);
  return new TZDate(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + daysFromToday,
    hour,
    minute,
    BUSINESS_TZ,
  ).toISOString();
}
