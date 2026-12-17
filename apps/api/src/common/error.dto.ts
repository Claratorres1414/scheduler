import { ApiPropertyOptional } from '@nestjs/swagger';

export class ErrorConflictDto {
  start: Date;
  end: Date;
}

export class ErrorDto {
  /** @example 409 */
  statusCode: number;
  /** @example "Conflict" */
  error: string;
  /** @example "Resource already booked for this time range" */
  message: string;
  /** @example "4bf92f3577b34da6a3ce929d0e0e4736" */
  traceId: string | null;
  /** Ocorrências em conflito, presentes só em alguns 409 de série */
  @ApiPropertyOptional({ type: () => [ErrorConflictDto] })
  conflicts?: ErrorConflictDto[];
}
