import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ReservationStatus, ResourceType } from '../generated/prisma/enums';
import { DayOfWeek } from './reservation-series';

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

export class ReservationSeriesDto {
  /** `null` no formato da prévia (`dryRun`) */
  id: string | null;
  resource: ReservationResourceDto;
  user: ReservationUserDto;
  @ApiProperty({ enum: DayOfWeek, isArray: true })
  daysOfWeek: DayOfWeek[];
  interval: number;
  /** @example "2027-03-30" */
  until: string;
  reservations: ReservationDto[];
  skipped: { start: Date; end: Date; reason: 'CONFLICT' }[];
}

/** Ocorrência da prévia: só o intervalo, porque recurso e usuário já estão na série. */
export class SeriesOccurrencePreviewDto {
  start: Date;
  end: Date;
}

/** Resposta de `dryRun=true`: nada foi gravado, por isso `id` é `null`. */
export class ReservationSeriesPreviewDto {
  @ApiProperty({ type: String, nullable: true })
  id: null;
  resource: ReservationResourceDto;
  user: ReservationUserDto;
  @ApiProperty({ enum: DayOfWeek, isArray: true })
  daysOfWeek: DayOfWeek[];
  interval: number;
  /** @example "2027-03-30" */
  until: string;
  reservations: SeriesOccurrencePreviewDto[];
  skipped: { start: Date; end: Date; reason: 'CONFLICT' }[];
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

export class RecurrenceDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsEnum(DayOfWeek, { each: true })
  @ApiProperty({ enum: DayOfWeek, isArray: true, example: ['TUE', 'THU'] })
  daysOfWeek: DayOfWeek[];

  /** Semanas entre ocorrências: 1 = semanal, 2 = quinzenal. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  @ApiPropertyOptional({ minimum: 1, maximum: 4, default: 1 })
  interval?: number;

  /**
   * Última data (inclusiva) da série, no dia local de America/Sao_Paulo
   * @example "2027-03-30"
   */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'until must be YYYY-MM-DD' })
  @IsISO8601({ strict: true }, { message: 'until must be a valid date' })
  until: string;

  /**
   * `false` (padrão): qualquer ocorrência em conflito recusa a série com 409.
   * `true`: grava só as ocorrências livres e devolve as puladas em `skipped`;
   * se todas estiverem em conflito, responde 409 e nada é gravado.
   */
  @IsOptional()
  @IsBoolean()
  @ApiPropertyOptional({
    default: false,
    description:
      'Grava só as ocorrências livres e devolve as puladas em `skipped`. Se todas estiverem em conflito, responde 409 e não grava nada.',
  })
  skipConflicts?: boolean;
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

  /** Presente só para criar uma série semanal */
  @IsOptional()
  @ValidateNested()
  @Type(() => RecurrenceDto)
  @ApiPropertyOptional({ type: () => RecurrenceDto })
  recurrence?: RecurrenceDto;
}

export class CreateReservationQueryDto {
  /** `true` só valida e mostra as datas livres e em conflito, sem gravar. Exige `recurrence`. */
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  @ApiPropertyOptional({ type: Boolean })
  dryRun?: boolean;
}

export enum ReservationScope {
  Upcoming = 'upcoming',
  Past = 'past',
}

export class CancelSeriesQueryDto {
  /**
   * Cancela só as ocorrências que começam nesse dia (America/Sao_Paulo) ou depois.
   * @example "2027-02-09"
   */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from must be YYYY-MM-DD' })
  @IsISO8601({ strict: true }, { message: 'from must be a valid date' })
  @ApiPropertyOptional({ example: '2027-02-09' })
  from?: string;
}

export class MyReservationsQueryDto {
  @IsEnum(ReservationScope)
  scope: ReservationScope;
}
