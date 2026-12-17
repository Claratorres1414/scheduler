import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { cancelReservation, cancelSeries } from '../api/client';
import { myReservationsQuery, reservationsKey } from '../api/queries';
import type {
  Reservation,
  ReservationScope,
  ReservationSeries,
} from '../api/types';
import { ErrorMessage, Message } from '../components/Message';
import { businessDateOf, formatDate, formatTime } from '../time';
import { useNow } from '../useNow';
import styles from './MyReservationsPage.module.css';

type CancelRequest = { id: string } | { seriesId: string; from?: string };

const TABS: { scope: ReservationScope; label: string; empty: string }[] = [
  {
    scope: 'upcoming',
    label: 'Próximas',
    empty: 'Você não tem reservas próximas.',
  },
  {
    scope: 'past',
    label: 'Anteriores',
    empty: 'Você não tem reservas anteriores.',
  },
];

export function MyReservationsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState(TABS[0]);
  const reservations = useQuery(myReservationsQuery(tab.scope));
  const cancel = useMutation({
    mutationFn: (
      request: CancelRequest,
    ): Promise<Reservation | ReservationSeries> =>
      'seriesId' in request
        ? cancelSeries(request.seriesId, request.from)
        : cancelReservation(request.id),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: reservationsKey }),
  });
  const now = useNow();

  function confirmCancel(message: string, request: CancelRequest) {
    if (window.confirm(message)) cancel.mutate(request);
  }

  return (
    <>
      <h1>Minhas reservas</h1>
      <div className={styles.tabs} role="tablist">
        {TABS.map((option) => (
          <button
            key={option.scope}
            type="button"
            role="tab"
            aria-selected={option === tab}
            onClick={() => {
              cancel.reset();
              setTab(option);
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
      {cancel.error && <ErrorMessage error={cancel.error} />}
      {reservations.error ? (
        <ErrorMessage error={reservations.error}>
          Não foi possível carregar suas reservas.
        </ErrorMessage>
      ) : !reservations.data ? (
        <Message>Carregando…</Message>
      ) : reservations.data.length === 0 ? (
        <Message>{tab.empty}</Message>
      ) : (
        <ul className={styles.list}>
          {reservations.data.map((reservation) => (
            <li key={reservation.id} className={styles.item}>
              <div>
                <strong>{reservation.resource.name}</strong>
                <span className={styles.when}>
                  {formatDate(reservation.start)} ·{' '}
                  {formatTime(reservation.start)}–{formatTime(reservation.end)}
                </span>
              </div>
              {reservation.seriesId !== null && (
                <span className={styles.badge}>Série</span>
              )}
              {reservation.status === 'CANCELLED' && (
                <span className={styles.badge}>Cancelada</span>
              )}
              {reservation.status === 'CONFIRMED' &&
                reservation.start > now &&
                (reservation.seriesId === null ? (
                  <button
                    type="button"
                    disabled={cancel.isPending}
                    onClick={() =>
                      confirmCancel(
                        `Cancelar a reserva de ${reservation.resource.name}?`,
                        { id: reservation.id },
                      )
                    }
                  >
                    Cancelar
                  </button>
                ) : (
                  <SeriesActions
                    reservation={reservation}
                    seriesId={reservation.seriesId}
                    disabled={cancel.isPending}
                    onCancel={confirmCancel}
                  />
                ))}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

interface SeriesActionsProps {
  reservation: Reservation;
  seriesId: string;
  disabled: boolean;
  onCancel: (message: string, request: CancelRequest) => void;
}

function SeriesActions({
  reservation,
  seriesId,
  disabled,
  onCancel,
}: SeriesActionsProps) {
  const name = reservation.resource.name;
  return (
    <div className={styles.actions}>
      <button
        type="button"
        disabled={disabled}
        onClick={() =>
          onCancel(
            `Cancelar só esta reserva de ${name}? As outras ocorrências da série continuam.`,
            { id: reservation.id },
          )
        }
      >
        Cancelar esta
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() =>
          onCancel(
            `Cancelar esta ocorrência e as próximas da série de ${name}? As anteriores continuam.`,
            { seriesId, from: businessDateOf(reservation.start) },
          )
        }
      >
        Esta e as próximas
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() =>
          onCancel(
            `Cancelar todas as ocorrências futuras da série de ${name}?`,
            { seriesId },
          )
        }
      >
        Série inteira
      </button>
    </div>
  );
}
