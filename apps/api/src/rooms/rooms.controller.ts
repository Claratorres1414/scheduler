import { Controller, Get, Query } from '@nestjs/common';
import { ApiProperty, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsISO8601, Matches, Min } from 'class-validator';
import { violationError } from '../common/rule-violation';
import { PrismaService } from '../prisma.service';
import { checkNewReservation } from '../reservations/reservation-rules';
import { ResourceDto } from '../resources/resource.dto';
import { filterAvailableRooms, toBusinessInstant } from './room-availability';

export class AvailableRoomsQueryDto {
  /**
   * Day in America/Sao_Paulo
   * @example "2026-12-21"
   */
  @ApiProperty({ example: '2026-12-21' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  @IsISO8601({ strict: true }, { message: 'date must be a valid date' })
  date: string;

  /**
   * Start time in America/Sao_Paulo (HH:mm)
   * @example "14:00"
   */
  @ApiProperty({ example: '14:00' })
  @Matches(/^\d{2}:\d{2}$/, { message: 'start must be HH:mm' })
  start: string;

  /**
   * End time in America/Sao_Paulo (HH:mm)
   * @example "16:00"
   */
  @ApiProperty({ example: '16:00' })
  @Matches(/^\d{2}:\d{2}$/, { message: 'end must be HH:mm' })
  end: string;

  /**
   * Number of people (rooms with capacity >= people)
   * @example 5
   */
  @ApiProperty({ example: 5, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  people: number;
}

const resourceSelect = {
  id: true,
  type: true,
  name: true,
  description: true,
  capacity: true,
  location: true,
} as const;

@ApiTags('rooms')
@Controller('rooms')
export class RoomsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('available')
  @ApiResponse({
    status: 400,
    description:
      'Regra de horário violada: desalinhado em 30 min, fim antes do início, mais de 4 h ou fora de 08:00–20:00',
  })
  @ApiResponse({ status: 422, description: 'Data/horário no passado' })
  async available(
    @Query() query: AvailableRoomsQueryDto,
  ): Promise<ResourceDto[]> {
    const start = toBusinessInstant(query.date, query.start);
    const end = toBusinessInstant(query.date, query.end);
    const violation = checkNewReservation(start, end, new Date());
    if (violation) throw violationError(violation);

    const rooms = await this.prisma.resource.findMany({
      where: { type: 'ROOM', capacity: { gte: query.people } },
      select: resourceSelect,
    });
    const bookings = await this.prisma.reservation.findMany({
      where: {
        resourceId: { in: rooms.map((room) => room.id) },
        status: 'CONFIRMED',
        startAt: { lt: end },
        endAt: { gt: start },
      },
      select: { resourceId: true, startAt: true, endAt: true, status: true },
    });
    return filterAvailableRooms(rooms, bookings, start, end, query.people);
  }
}
