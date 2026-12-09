import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { DATABASE_URL } from '../src/database-url';
import { PrismaClient } from '../src/generated/prisma/client';

const prisma = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: DATABASE_URL }),
});

const users = [
  { name: 'Ana Souza', email: 'ana.souza@example.com' },
  { name: 'Bruno Costa', email: 'bruno.costa@example.com' },
  { name: 'Carla Mendes', email: 'carla.mendes@example.com' },
  { name: 'Diego Rocha', email: 'diego.rocha@example.com' },
  { name: 'Eduarda Alves', email: 'eduarda.alves@example.com' },
];

const STOCKROOM = 'Almoxarifado – Térreo';

const resources = [
  { type: 'ROOM', name: 'Sala Atlântico', capacity: 8, location: '2º andar' },
  { type: 'ROOM', name: 'Sala Pantanal', capacity: 4, location: '2º andar' },
  { type: 'ROOM', name: 'Sala Cerrado', capacity: 12, location: '3º andar' },
  { type: 'ROOM', name: 'Sala Caatinga', capacity: 6, location: '3º andar' },
  {
    type: 'ROOM',
    name: 'Auditório Amazônia',
    capacity: 40,
    location: 'Térreo',
  },
  { type: 'EQUIPMENT', name: 'Projetor Epson', location: STOCKROOM },
  { type: 'EQUIPMENT', name: 'Notebook Dell', location: STOCKROOM },
  { type: 'EQUIPMENT', name: 'Câmera Sony', location: STOCKROOM },
  {
    type: 'EQUIPMENT',
    name: 'Kit de videoconferência Logitech',
    location: STOCKROOM,
  },
  { type: 'EQUIPMENT', name: 'Caixa de som JBL', location: STOCKROOM },
] as const;

async function main() {
  const [userCount, resourceCount] = await Promise.all([
    prisma.user.count(),
    prisma.resource.count(),
  ]);
  if (userCount > 0 || resourceCount > 0) {
    console.log('Seed skipped: database already has data');
    return;
  }
  await prisma.user.createMany({ data: users });
  await prisma.resource.createMany({ data: [...resources] });
  console.log(`Seeded ${users.length} users and ${resources.length} resources`);
}

void main().finally(() => prisma.$disconnect());
