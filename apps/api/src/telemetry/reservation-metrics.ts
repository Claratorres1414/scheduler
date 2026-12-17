import { metrics } from '@opentelemetry/api';

const meter = metrics.getMeter('scheduler-api');

export const reservationMetrics = {
  created: meter.createCounter('reservations.created', {
    description: 'Reservations created',
  }),
  conflicts: meter.createCounter('reservations.conflicts', {
    description: 'Reservation attempts rejected because of an overlap',
  }),
  cancelled: meter.createCounter('reservations.cancelled', {
    description: 'Reservations cancelled',
  }),
  seriesCreated: meter.createCounter('reservations.series_created', {
    description: 'Recurring reservation series created',
  }),
};
