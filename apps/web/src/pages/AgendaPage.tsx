import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { buildSlots, endOptions, type Slot } from '../agenda';
import { createReservation } from '../api/client';
import {
  reservationsKey,
  resourceReservationsQuery,
  resourcesQuery,
} from '../api/queries';
import { ApiError } from '../api/types';
import { ErrorMessage, Message } from '../components/Message';
import { formatTime, todayInBusinessTz } from '../time';
import { useNow } from '../useNow';
import styles from './AgendaPage.module.css';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CONFLICT_MESSAGE =
  'Este horário acabou de ser reservado por outra pessoa.';
const SLOT_LABEL: Record<Exclude<Slot['kind'], 'booked'>, string> = {
  free: 'Livre',
  past: 'Encerrado',
};

export function AgendaPage() {
  const [params, setParams] = useSearchParams();
  const resourceId = params.get('resourceId') ?? '';
  const dateParam = params.get('date') ?? '';
  const date = DATE_PATTERN.test(dateParam) ? dateParam : todayInBusinessTz();
  const resources = useQuery(resourcesQuery());

  function show(next: { resourceId: string; date: string }) {
    setParams(next.resourceId ? next : { date: next.date });
  }

  return (
    <>
      <h1>Agenda</h1>
      <div className={styles.controls}>
        <label>
          Recurso
          <select
            value={resourceId}
            onChange={(event) => show({ resourceId: event.target.value, date })}
          >
            <option value="">Escolha um recurso</option>
            {resources.data?.map((resource) => (
              <option key={resource.id} value={resource.id}>
                {resource.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Data
          <input
            type="date"
            value={date}
            onChange={(event) =>
              event.target.value &&
              show({ resourceId, date: event.target.value })
            }
          />
        </label>
      </div>
      {resources.error && (
        <ErrorMessage error={resources.error}>
          Não foi possível carregar os recursos.
        </ErrorMessage>
      )}
      {resourceId ? (
        <Schedule
          key={`${resourceId}/${date}`}
          resourceId={resourceId}
          date={date}
        />
      ) : (
        <Message>Escolha um recurso para ver a agenda.</Message>
      )}
    </>
  );
}

function Schedule({ resourceId, date }: { resourceId: string; date: string }) {
  const queryClient = useQueryClient();
  const reservations = useQuery(resourceReservationsQuery(resourceId, date));
  const [selectedStart, setSelectedStart] = useState<number | null>(null);
  const now = useNow();
  const book = useMutation({
    mutationFn: createReservation,
    onSuccess: () => setSelectedStart(null),
    onError: (error) => {
      if (isConflict(error)) setSelectedStart(null);
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: reservationsKey }),
  });

  if (reservations.error) {
    return (
      <ErrorMessage error={reservations.error}>
        Não foi possível carregar a agenda.
      </ErrorMessage>
    );
  }
  if (!reservations.data) return <Message>Carregando…</Message>;

  const slots = buildSlots(date, reservations.data, now);

  function toggle(start: Date) {
    book.reset();
    setSelectedStart((current) =>
      current === start.getTime() ? null : start.getTime(),
    );
  }

  return (
    <>
      <div className={styles.feedback}>
        {book.isSuccess && <Message tone="success">Reserva confirmada</Message>}
        {book.error && (
          <ErrorMessage error={book.error}>
            {isConflict(book.error) ? CONFLICT_MESSAGE : undefined}
          </ErrorMessage>
        )}
      </div>
      <ol className={styles.slots}>
        {slots.map((slot) => (
          <li key={slot.start.getTime()}>
            <button
              type="button"
              className={`${styles.slot} ${styles[slot.kind]}`}
              disabled={slot.kind !== 'free'}
              aria-expanded={
                slot.kind === 'free'
                  ? selectedStart === slot.start.getTime()
                  : undefined
              }
              onClick={() => toggle(slot.start)}
            >
              <span className={styles.time}>{formatTime(slot.start)}</span>
              <span>
                {slot.kind === 'booked'
                  ? slot.reservation.user.name
                  : SLOT_LABEL[slot.kind]}
              </span>
            </button>
            {slot.kind === 'free' && selectedStart === slot.start.getTime() && (
              <BookingForm
                start={slot.start}
                options={endOptions(date, slot.start, reservations.data)}
                pending={book.isPending}
                onSubmit={(end) =>
                  book.mutate({ resourceId, start: slot.start, end })
                }
              />
            )}
          </li>
        ))}
      </ol>
    </>
  );
}

function BookingForm({
  start,
  options,
  pending,
  onSubmit,
}: {
  start: Date;
  options: Date[];
  pending: boolean;
  onSubmit: (end: Date) => void;
}) {
  const [end, setEnd] = useState(options[0].getTime());

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(new Date(end));
      }}
    >
      <span>
        Início <strong>{formatTime(start)}</strong>
      </span>
      <label>
        Fim
        <select
          value={end}
          onChange={(event) => setEnd(Number(event.target.value))}
        >
          {options.map((option) => (
            <option key={option.getTime()} value={option.getTime()}>
              {formatTime(option)}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className={styles.primary} disabled={pending}>
        Reservar
      </button>
    </form>
  );
}

function isConflict(error: Error) {
  return error instanceof ApiError && error.statusCode === 409;
}
