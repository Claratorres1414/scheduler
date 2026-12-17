import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsISO8601, IsUUID, Matches } from 'class-validator';
import { ReservationStatus, ResourceType } from '../generated/prisma/enums';

const UTC_OFFSET = /(Z|[+-]\d{2}:\d{2})$/;

class ReservationResourceDto {
  id: string;
  name: string;
  @ApiProperty({ enum: ResourceType })
  type: ResourceType;
}

class ReservationUserDto {
  id: string;
  name: string;
}

export class ReservationDto {
  id: string;
  resource: ReservationResourceDto;
  user: ReservationUserDto;
  start: Date;
  end: Date;
  @ApiProperty({ enum: ReservationStatus })
  status: ReservationStatus;
  createdAt: Date;
  cancelledAt: Date | null;
  /** Série à qual a reserva pertence; `null` em reserva avulsa */
  seriesId: string | null;
}

export class CreateReservationDto {
  @IsUUID()
  resourceId: string;

  /** @example "2026-12-09T13:00:00.000Z" */
  @IsISO8601({ strict: true })
  @Matches(UTC_OFFSET, { message: 'start must include a UTC offset' })
  start: string;

  /** @example "2026-12-09T14:30:00.000Z" */
  @IsISO8601({ strict: true })
  @Matches(UTC_OFFSET, { message: 'end must include a UTC offset' })
  end: string;
}

export enum ReservationScope {
  Upcoming = 'upcoming',
  Past = 'past',
}

export class MyReservationsQueryDto {
  @IsEnum(ReservationScope)
  scope: ReservationScope;
}
