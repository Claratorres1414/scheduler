import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { ErrorDto } from '../common/error.dto';
import { CurrentUser } from '../common/current-user.decorator';
import type { User } from '../generated/prisma/client';
import {
  CreateReservationDto,
  MyReservationsQueryDto,
  ReservationDto,
} from './reservation.dto';
import { ReservationsService } from './reservations.service';

@ApiTags('reservations')
@Controller()
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  @Post('reservations')
  @ApiResponse({
    status: 400,
    type: ErrorDto,
    description:
      'Invalid body, misaligned, outside business hours or longer than 4h',
  })
  @ApiResponse({
    status: 404,
    type: ErrorDto,
    description: 'Resource not found',
  })
  @ApiResponse({
    status: 409,
    type: ErrorDto,
    description: 'Overlaps a confirmed reservation',
  })
  @ApiResponse({
    status: 422,
    type: ErrorDto,
    description: 'Starts in the past',
  })
  create(
    @CurrentUser() user: User,
    @Body() dto: CreateReservationDto,
  ): Promise<ReservationDto> {
    return this.reservations.create(user, dto);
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

  @Get('me/reservations')
  listMine(
    @CurrentUser() user: User,
    @Query() query: MyReservationsQueryDto,
  ): Promise<ReservationDto[]> {
    return this.reservations.listMine(user, query.scope);
  }
}
