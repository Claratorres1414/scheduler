export type ResourceType = 'ROOM' | 'EQUIPMENT';
export type ReservationStatus = 'CONFIRMED' | 'CANCELLED';
export type ReservationScope = 'upcoming' | 'past';

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface Resource {
  id: string;
  type: ResourceType;
  name: string;
  description: string | null;
  capacity: number | null;
  location: string | null;
}

export interface Reservation {
  id: string;
  resource: Pick<Resource, 'id' | 'name' | 'type'>;
  user: Pick<User, 'id' | 'name'>;
  start: Date;
  end: Date;
  status: ReservationStatus;
  createdAt: Date;
  cancelledAt: Date | null;
  seriesId: string | null;
}

export type DayOfWeek = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';

export interface SeriesOccurrence {
  start: Date;
  end: Date;
}

export interface SkippedOccurrence extends SeriesOccurrence {
  reason: 'CONFLICT';
}

/** Série criada ou cancelada: `id` preenchido e ocorrências completas. */
export interface ReservationSeries {
  id: string;
  resource: Reservation['resource'];
  user: Reservation['user'];
  daysOfWeek: DayOfWeek[];
  interval: number;
  until: string;
  reservations: Reservation[];
  skipped: SkippedOccurrence[];
}

export class ApiError extends Error {
  readonly statusCode: number;
  readonly error: string;
  readonly traceId: string | null;

  constructor(
    statusCode: number,
    error: string,
    message: string,
    traceId: string | null,
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.error = error;
    this.traceId = traceId;
  }
}
