import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { createReservation, type RoomSearch } from '../api/client';
import { availableRoomsQuery, reservationsKey } from '../api/queries';
import { ApiError, type Resource } from '../api/types';
import { ErrorMessage, Message } from '../components/Message';
import { atBusinessTime, formatDate, todayInBusinessTz } from '../time';
import styles from './FindRoomPage.module.css';

const CONFLICT_MESSAGE = 'Esta sala acabou de ser reservada por outra pessoa.';
const TIMES = Array.from({ length: 25 }, (_, i) => {
  const minutes = 8 * 60 + i * 30;
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
});

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

export function FindRoomPage() {
  const [draft, setDraft] = useState({
    date: todayInBusinessTz(),
    start: '14:00',
    end: '16:00',
    people: '5',
  });
  const [search, setSearch] = useState<(RoomSearch & { at: number }) | null>(
    null,
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    setSearch({ ...draft, people: Number(draft.people), at: Date.now() });
  }

  return (
    <>
      <h1>Encontrar sala</h1>
      <form className={styles.form} onSubmit={submit}>
        <label>
          Data
          <input
            type="date"
            required
            value={draft.date}
            onChange={(event) =>
              setDraft({ ...draft, date: event.target.value })
            }
          />
        </label>
        <label>
          Início
          <select
            value={draft.start}
            onChange={(event) =>
              setDraft({ ...draft, start: event.target.value })
            }
          >
            {TIMES.map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </select>
        </label>
        <label>
          Fim
          <select
            value={draft.end}
            onChange={(event) =>
              setDraft({ ...draft, end: event.target.value })
            }
          >
            {TIMES.map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </select>
        </label>
        <label>
          Pessoas
          <input
            type="number"
            min="1"
            required
            value={draft.people}
            onChange={(event) =>
              setDraft({ ...draft, people: event.target.value })
            }
          />
        </label>
        <button type="submit" className={styles.primary}>
          Buscar
        </button>
      </form>
      {search && <Results key={search.at} search={search} />}
    </>
  );
}

function Results({ search }: { search: RoomSearch }) {
  const queryClient = useQueryClient();
  const rooms = useQuery(availableRoomsQuery(search));
  const book = useMutation({
    mutationFn: (room: Resource) =>
      createReservation({
        resourceId: room.id,
        start: atBusinessTime(search.date, toMinutes(search.start)),
        end: atBusinessTime(search.date, toMinutes(search.end)),
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: reservationsKey }),
  });

  function reserve(room: Resource) {
    const question = `Reservar ${room.name} em ${formatDate(atBusinessTime(search.date, toMinutes(search.start)))}, ${search.start}–${search.end}?`;
    if (window.confirm(question)) book.mutate(room);
  }

  return (
    <section className={styles.results}>
      <div className={styles.feedback}>
        {book.isSuccess && (
          <Message tone="success">
            Reserva confirmada: {book.variables?.name}.{' '}
            <Link to="/minhas-reservas">Ver em Minhas reservas</Link>
          </Message>
        )}
        {book.error && (
          <ErrorMessage error={book.error}>
            {isConflict(book.error) ? CONFLICT_MESSAGE : undefined}
          </ErrorMessage>
        )}
      </div>
      {rooms.error ? (
        <ErrorMessage error={rooms.error} />
      ) : !rooms.data ? (
        <Message>Carregando…</Message>
      ) : rooms.data.length === 0 ? (
        <Message>Nenhuma sala disponível para esse horário.</Message>
      ) : (
        <ul className={styles.list}>
          {rooms.data.map((room) => (
            <li key={room.id} className={styles.item}>
              <div>
                <h2>{room.name}</h2>
                <p className={styles.meta}>
                  Capacidade: {room.capacity} ·{' '}
                  {room.location ?? 'Local não informado'}
                </p>
              </div>
              <button
                type="button"
                className={styles.primary}
                disabled={book.isPending}
                onClick={() => reserve(room)}
              >
                Reservar
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function isConflict(error: Error) {
  return error instanceof ApiError && error.statusCode === 409;
}
