import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { trace } from '@opentelemetry/api';
import { violationError } from '../common/rule-violation';
import type { User } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';
import { reservationMetrics } from '../telemetry/reservation-metrics';
import {
  CreateReservationDto,
  RecurrenceDto,
  ReservationDto,
  ReservationScope,
  ReservationSeriesDto,
  ReservationSeriesPreviewDto,
} from './reservation.dto';
import {
  encodeDaysOfWeek,
  reservationInclude,
  seriesInclude,
  toReservationResponse,
  toSeriesPreviewResponse,
  toSeriesResponse,
} from './reservation.mapper';
import { checkCancellation, checkNewReservation } from './reservation-rules';
import {
  checkNewSeries,
  expandOccurrences,
  partitionByConflict,
  selectCancellable,
  SeriesPattern,
} from './reservation-series';

const SCOPES = {
  [ReservationScope.Upcoming]: (now: Date) => ({
    where: { endAt: { gt: now } },
    orderBy: { startAt: 'asc' as const },
  }),
  [ReservationScope.Past]: (now: Date) => ({
    where: { endAt: { lte: now } },
    orderBy: { startAt: 'desc' as const },
  }),
};

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(
    user: User,
    dto: CreateReservationDto,
    dryRun = false,
  ): Promise<
    ReservationDto | ReservationSeriesDto | ReservationSeriesPreviewDto
  > {
    if (dto.recurrence) {
      return this.createSeries(user, dto, dto.recurrence, dryRun);
    }
    if (dryRun) {
      throw new BadRequestException('dryRun only applies to recurring series');
    }

    const start = new Date(dto.start);
    const end = new Date(dto.end);
    trace.getActiveSpan()?.setAttribute('resource.id', dto.resourceId);

    const violation = checkNewReservation(start, end, new Date());
    if (violation) throw violationError(violation);

    const resource = await this.prisma.resource.findUnique({
      where: { id: dto.resourceId },
    });
    if (!resource) throw violationError({ kind: 'RESOURCE_NOT_FOUND' });
    const attributes = { 'resource.type': resource.type };

    const created = await this.prisma.$transaction(async (tx) => {
      const overlapping = await tx.reservation.findFirst({
        where: {
          resourceId: resource.id,
          status: 'CONFIRMED',
          startAt: { lt: end },
          endAt: { gt: start },
        },
        select: { id: true },
      });
      if (overlapping) return null;
      return tx.reservation.create({
        data: {
          resourceId: resource.id,
          userId: user.id,
          startAt: start,
          endAt: end,
        },
        include: reservationInclude,
      });
    });

    if (!created) {
      reservationMetrics.conflicts.add(1, attributes);
      this.logger.warn(
        { 'resource.id': resource.id, 'user.id': user.id, start, end },
        'Reservation conflict',
      );
      throw violationError({ kind: 'CONFLICT' });
    }

    trace.getActiveSpan()?.setAttribute('reservation.id', created.id);
    reservationMetrics.created.add(1, attributes);
    this.logger.log(
      {
        'reservation.id': created.id,
        'resource.id': resource.id,
        'user.id': user.id,
      },
      'Reservation created',
    );
    return toReservationResponse(created);
  }

  /**
   * Série tudo ou nada: ou grava todas as ocorrências, ou nenhuma.
   * Com `dryRun`, só devolve a prévia: não grava nem registra métricas.
   */
  private async createSeries(
    user: User,
    dto: CreateReservationDto,
    recurrence: RecurrenceDto,
    dryRun: boolean,
  ): Promise<ReservationSeriesDto | ReservationSeriesPreviewDto> {
    const start = new Date(dto.start);
    const end = new Date(dto.end);
    trace.getActiveSpan()?.setAttribute('resource.id', dto.resourceId);

    const pattern: SeriesPattern = {
      start,
      end,
      daysOfWeek: recurrence.daysOfWeek,
      interval: recurrence.interval ?? 1,
      until: recurrence.until,
    };
    const violation = checkNewSeries(pattern, new Date());
    if (violation) throw violationError(violation);

    const resource = await this.prisma.resource.findUnique({
      where: { id: dto.resourceId },
    });
    if (!resource) throw violationError({ kind: 'RESOURCE_NOT_FOUND' });
    const attributes = { 'resource.type': resource.type };

    const occurrences = expandOccurrences(pattern);
    const skipConflicts = recurrence.skipConflicts ?? false;
    const firstStart = occurrences[0].start;
    const lastEnd = new Date(
      Math.max(...occurrences.map((o) => o.end.getTime())),
    );

    if (dryRun) {
      const existing = await this.prisma.reservation.findMany({
        where: {
          resourceId: resource.id,
          status: 'CONFIRMED',
          startAt: { lt: lastEnd },
          endAt: { gt: firstStart },
        },
        select: { startAt: true, endAt: true, status: true },
      });
      const { free, conflicts } = partitionByConflict(occurrences, existing);
      return toSeriesPreviewResponse({
        resource,
        user: { id: user.id, name: user.name },
        daysOfWeek: recurrence.daysOfWeek,
        interval: pattern.interval,
        until: recurrence.until,
        free,
        conflicts,
      });
    }

    const outcome = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.reservation.findMany({
        where: {
          resourceId: resource.id,
          status: 'CONFIRMED',
          startAt: { lt: lastEnd },
          endAt: { gt: firstStart },
        },
        select: { startAt: true, endAt: true, status: true },
      });
      const { free, conflicts } = partitionByConflict(occurrences, existing);
      const refused =
        conflicts.length > 0 && (!skipConflicts || free.length === 0);
      if (refused) return { kind: 'conflict' as const, conflicts };

      const series = await tx.reservationSeries.create({
        data: {
          resourceId: resource.id,
          userId: user.id,
          daysOfWeek: encodeDaysOfWeek(recurrence.daysOfWeek),
          interval: pattern.interval,
          until: recurrence.until,
          reservations: {
            create: free.map((o) => ({
              resourceId: resource.id,
              userId: user.id,
              startAt: o.start,
              endAt: o.end,
            })),
          },
        },
        include: seriesInclude,
      });
      return { kind: 'created' as const, series, skipped: conflicts };
    });

    if (outcome.kind === 'conflict') {
      reservationMetrics.conflicts.add(outcome.conflicts.length, attributes);
      this.logger.warn(
        {
          'resource.id': resource.id,
          'user.id': user.id,
          start,
          end,
          conflicts: outcome.conflicts.length,
        },
        'Reservation series conflict',
      );
      throw violationError(
        { kind: 'SERIES_CONFLICT' },
        {
          conflicts: outcome.conflicts.map((c) => ({
            start: c.start,
            end: c.end,
          })),
        },
      );
    }

    const { series, skipped } = outcome;
    trace.getActiveSpan()?.setAttribute('series.id', series.id);
    reservationMetrics.created.add(series.reservations.length, attributes);
    if (skipped.length > 0) {
      reservationMetrics.conflicts.add(skipped.length, attributes);
    }
    reservationMetrics.seriesCreated.add(1, attributes);
    this.logger.log(
      {
        'series.id': series.id,
        'resource.id': resource.id,
        'user.id': user.id,
        occurrences: series.reservations.length,
        skipped: skipped.length,
      },
      'Reservation series created',
    );
    return toSeriesResponse(
      series,
      skipped.map((c) => ({
        start: c.start,
        end: c.end,
        reason: 'CONFLICT' as const,
      })),
    );
  }

  async listMine(
    user: User,
    scope: ReservationScope,
  ): Promise<ReservationDto[]> {
    const { where, orderBy } = SCOPES[scope](new Date());
    const rows = await this.prisma.reservation.findMany({
      where: { userId: user.id, ...where },
      include: reservationInclude,
      orderBy,
    });
    return rows.map(toReservationResponse);
  }

  /** Cancela as ocorrências canceláveis da série (todas, ou desde `from`), numa transação. */
  async cancelSeries(
    user: User,
    seriesId: string,
    from?: string,
  ): Promise<ReservationSeriesDto> {
    trace.getActiveSpan()?.setAttribute('series.id', seriesId);
    const now = new Date();
    const outcome = await this.prisma.$transaction(async (tx) => {
      const series = await tx.reservationSeries.findUnique({
        where: { id: seriesId },
        include: seriesInclude,
      });
      if (!series) throw violationError({ kind: 'SERIES_NOT_FOUND' });
      if (series.userId !== user.id)
        throw violationError({ kind: 'NOT_OWNER' });

      const cancellable = selectCancellable(series.reservations, now, from);
      if (cancellable.length === 0) return { series, cancelled: 0 };

      await tx.reservation.updateMany({
        where: { id: { in: cancellable.map((r) => r.id) } },
        data: { status: 'CANCELLED', cancelledAt: now },
      });
      const updated = await tx.reservationSeries.findUniqueOrThrow({
        where: { id: seriesId },
        include: seriesInclude,
      });
      return { series: updated, cancelled: cancellable.length };
    });

    const { series, cancelled } = outcome;
    if (cancelled > 0) {
      reservationMetrics.cancelled.add(cancelled, {
        'resource.type': series.resource.type,
      });
    }
    this.logger.log(
      {
        'series.id': series.id,
        'resource.id': series.resource.id,
        'user.id': user.id,
        cancelled,
      },
      'Reservation series cancelled',
    );
    return toSeriesResponse(series);
  }

  async cancel(user: User, id: string): Promise<ReservationDto> {
    trace.getActiveSpan()?.setAttribute('reservation.id', id);
    const cancelled = await this.prisma.$transaction(async (tx) => {
      const reservation = await tx.reservation.findUnique({ where: { id } });
      if (!reservation) throw violationError({ kind: 'RESERVATION_NOT_FOUND' });
      const now = new Date();
      const violation = checkCancellation(reservation, user.id, now);
      if (violation) throw violationError(violation);
      return tx.reservation.update({
        where: { id },
        data: { status: 'CANCELLED', cancelledAt: now },
        include: reservationInclude,
      });
    });

    trace.getActiveSpan()?.setAttribute('resource.id', cancelled.resourceId);
    reservationMetrics.cancelled.add(1, {
      'resource.type': cancelled.resource.type,
    });
    this.logger.log(
      {
        'reservation.id': id,
        'resource.id': cancelled.resourceId,
        'user.id': user.id,
      },
      'Reservation cancelled',
    );
    return toReservationResponse(cancelled);
  }
}
