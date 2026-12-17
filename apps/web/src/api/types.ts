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
