import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import type { Request, Response } from 'express';
import { LoggerModule } from 'nestjs-pino';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import type { AuthenticatedRequest } from './common/current-user.decorator';
import { UserGuard } from './common/user.guard';
import { PrismaService } from './prisma.service';
import { ReservationsController } from './reservations/reservations.controller';
import { ReservationsService } from './reservations/reservations.service';
import { ResourcesController } from './resources/resources.controller';
import { RoomsController } from './rooms/rooms.controller';
import { UsersController } from './users/users.controller';

const requestLog = (
  req: Request & AuthenticatedRequest,
  res: Response,
  { responseTime }: { responseTime: number },
) => ({
  method: req.method,
  route: (req.route as { path?: string } | undefined)?.path,
  status: res.statusCode,
  duration_ms: responseTime,
  'user.id': req.user?.id,
});

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        quietReqLogger: true,
        quietResLogger: true,
        customLogLevel: () => 'info',
        customSuccessObject: requestLog,
        customErrorObject: (req, res, _error, val: { responseTime: number }) =>
          requestLog(req, res, val),
        customSuccessMessage: () => 'request completed',
        customErrorMessage: () => 'request completed',
      },
    }),
  ],
  controllers: [
    UsersController,
    ResourcesController,
    ReservationsController,
    RoomsController,
  ],
  providers: [
    PrismaService,
    ReservationsService,
    { provide: APP_GUARD, useClass: UserGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
