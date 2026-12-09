import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { trace } from '@opentelemetry/api';
import { violationError } from '../common/rule-violation';
import { PrismaService } from '../prisma.service';
import {
  reservationInclude,
  toReservationResponse,
} from '../reservations/reservation.mapper';
import { ReservationDto } from '../reservations/reservation.dto';
import { businessDayRange } from '../reservations/reservation-rules';
import {
  DayQueryDto,
  ListResourcesQueryDto,
  ResourceDto,
} from './resource.dto';

const resourceSelect = {
  id: true,
  type: true,
  name: true,
  description: true,
  capacity: true,
  location: true,
} as const;

@ApiTags('resources')
@Controller('resources')
export class ResourcesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list(@Query() query: ListResourcesQueryDto): Promise<ResourceDto[]> {
    return this.prisma.resource.findMany({
      where: { type: query.type },
      select: resourceSelect,
      orderBy: { name: 'asc' },
    });
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string): Promise<ResourceDto> {
    return this.findResource(id);
  }

  @Get(':id/reservations')
  async listForDay(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: DayQueryDto,
  ): Promise<ReservationDto[]> {
    await this.findResource(id);
    const { from, to } = businessDayRange(query.date);
    const rows = await this.prisma.reservation.findMany({
      where: {
        resourceId: id,
        status: 'CONFIRMED',
        startAt: { lt: to },
        endAt: { gt: from },
      },
      include: reservationInclude,
      orderBy: { startAt: 'asc' },
    });
    return rows.map(toReservationResponse);
  }

  private async findResource(id: string): Promise<ResourceDto> {
    trace.getActiveSpan()?.setAttribute('resource.id', id);
    const resource = await this.prisma.resource.findUnique({
      where: { id },
      select: resourceSelect,
    });
    if (!resource) throw violationError({ kind: 'RESOURCE_NOT_FOUND' });
    return resource;
  }
}
