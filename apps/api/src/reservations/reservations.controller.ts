import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiExtraModels,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ErrorDto } from '../common/error.dto';
import { CurrentUser } from '../common/current-user.decorator';
import type { User } from '../generated/prisma/client';
import {
  CancelSeriesQueryDto,
  CreateReservationDto,
  CreateReservationQueryDto,
  MyReservationsQueryDto,
  ReservationDto,
  ReservationSeriesDto,
  ReservationSeriesPreviewDto,
} from './reservation.dto';
import { ReservationsService } from './reservations.service';

@ApiTags('reservations')
@ApiExtraModels(
  ReservationDto,
  ReservationSeriesDto,
  ReservationSeriesPreviewDto,
)
@Controller()
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  @Post('reservations')
  @ApiResponse({
    status: 201,
    description:
      'Sem `recurrence`: a reserva. Com `recurrence`: a série com suas ocorrências gravadas e `skipped` com as datas puladas por `skipConflicts`.',
    schema: {
      oneOf: [
        { $ref: getSchemaPath(ReservationDto) },
        { $ref: getSchemaPath(ReservationSeriesDto) },
      ],
    },
  })
  @ApiResponse({
    status: 200,
    description:
      'Com `dryRun=true`: prévia da série, sem gravar nada. `reservations` traz as datas livres (só start e end) e `skipped` as datas em conflito, com ou sem `skipConflicts`.',
    schema: { $ref: getSchemaPath(ReservationSeriesPreviewDto) },
  })
  @ApiResponse({
    status: 400,
    type: ErrorDto,
    description:
      'Invalid body, misaligned, outside business hours or longer than 4h. Série: SERIES_TOO_LONG (mais de 12 semanas ou 50 ocorrências), START_NOT_IN_PATTERN (início fora dos dias escolhidos) ou INVALID_RANGE (until antes do início). dryRun sem recurrence também responde 400.',
  })
  @ApiResponse({
    status: 404,
    type: ErrorDto,
    description: 'Resource not found',
  })
  @ApiResponse({
    status: 409,
    type: ErrorDto,
    description:
      'Overlaps a confirmed reservation. Série sem `skipConflicts`: a lista `conflicts` traz todas as ocorrências em conflito e nada é gravado. Série com `skipConflicts: true` e todas as ocorrências em conflito: a lista `conflicts` traz todas elas e nenhuma série é criada',
  })
  @ApiResponse({
    status: 422,
    type: ErrorDto,
    description: 'Starts in the past',
  })
  create(
    @CurrentUser() user: User,
    @Query() query: CreateReservationQueryDto,
    @Body() dto: CreateReservationDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<
    ReservationDto | ReservationSeriesDto | ReservationSeriesPreviewDto
  > {
    const dryRun = query.dryRun ?? false;
    if (dryRun) res.status(200);
    return this.reservations.create(user, dto, dryRun);
  }

  @Post('reservations/:id/cancel')
  @HttpCode(200)
  @ApiResponse({ status: 403, type: ErrorDto, description: 'Not the owner' })
  @ApiResponse({
    status: 404,
    type: ErrorDto,
    description: 'Reservation not found',
  })
  @ApiResponse({
    status: 422,
    type: ErrorDto,
    description: 'Already started or cancelled',
  })
  cancel(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReservationDto> {
    return this.reservations.cancel(user, id);
  }

  @Post('reservations/series/:id/cancel')
  @HttpCode(200)
  @ApiResponse({
    status: 200,
    type: ReservationSeriesDto,
    description:
      'Série com todas as ocorrências. Canceladas agora: as CONFIRMED que ainda não começaram (com `from`, só as que começam em `from` ou depois). Se nenhuma for cancelável, a série volta inalterada.',
  })
  @ApiResponse({
    status: 400,
    type: ErrorDto,
    description: 'Invalid id or from (not YYYY-MM-DD)',
  })
  @ApiResponse({ status: 403, type: ErrorDto, description: 'Not the owner' })
  @ApiResponse({
    status: 404,
    type: ErrorDto,
    description: 'Series not found',
  })
  cancelSeries(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: CancelSeriesQueryDto,
  ): Promise<ReservationSeriesDto> {
    return this.reservations.cancelSeries(user, id, query.from);
  }

  @Get('me/reservations')
  listMine(
    @CurrentUser() user: User,
    @Query() query: MyReservationsQueryDto,
  ): Promise<ReservationDto[]> {
    return this.reservations.listMine(user, query.scope);
  }
}
