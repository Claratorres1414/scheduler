import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { buildSlots, endOptions, type Slot } from '../agenda';
import { createReservation, type SeriesInput } from '../api/client';
import {
  reservationsKey,
  resourceReservationsQuery,
  resourcesQuery,
} from '../api/queries';
import { ApiError, type DayOfWeek, type SeriesOccurrence } from '../api/types';
import { ErrorMessage, Message } from '../components/Message';
import {
  addDaysToDate,
  businessDayOfWeek,
  formatDate,
  formatTime,
  todayInBusinessTz,
} from '../time';
import { useNow } from '../useNow';
import styles from './AgendaPage.module.css';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CONFLICT_MESSAGE =
  'Este horário acabou de ser reservado por outra pessoa.';
const SLOT_LABEL: Record<Exclude<Slot['kind'], 'booked'>, string> = {
  free: 'Livre',
  past: 'Encerrado',
};
/** Limite de "Até": 12 semanas a partir da data da reserva. */
const MAX_SERIES_DAYS = 84;
const DAY_OPTIONS: { day: DayOfWeek; label: string }[] = [
  { day: 'MON', label: 'Seg' },
  { day: 'TUE', label: 'Ter' },
  { day: 'WED', label: 'Qua' },
  { day: 'THU', label: 'Qui' },
  { day: 'FRI', label: 'Sex' },
  { day: 'SAT', label: 'Sáb' },
  { day: 'SUN', label: 'Dom' },
];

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
  const [seriesCreated, setSeriesCreated] = useState<{
    count: number;
    skipped: SeriesOccurrence[];
  } | null>(null);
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
    setSeriesCreated(null);
    setSelectedStart((current) =>
      current === start.getTime() ? null : start.getTime(),
    );
  }

  function onSeriesCreated(count: number, skipped: SeriesOccurrence[]) {
    setSeriesCreated({ count, skipped });
    setSelectedStart(null);
  }

  return (
    <>
      <div className={styles.feedback}>
        {book.isSuccess && <Message tone="success">Reserva confirmada</Message>}
        {seriesCreated !== null && (
          <>
            <Message tone="success">
              {seriesCreated.count === 1
                ? '1 reserva criada'
                : `${seriesCreated.count} reservas criadas`}
              {' · '}
              <Link to="/minhas-reservas">Ver em Minhas reservas</Link>
            </Message>
            {seriesCreated.skipped.length > 0 && (
              <div className={styles.unsaved}>
                <p>Não salvas por conflito:</p>
                <ul aria-label="Datas não salvas">
                  {seriesCreated.skipped.map((item) => (
                    <li key={item.start.getTime()}>{occurrenceLabel(item)}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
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
                resourceId={resourceId}
                date={date}
                start={slot.start}
                options={endOptions(date, slot.start, reservations.data)}
                pending={book.isPending}
                onSubmit={(end) =>
                  book.mutate({ resourceId, start: slot.start, end })
                }
                onSeriesCreated={onSeriesCreated}
              />
            )}
          </li>
        ))}
      </ol>
    </>
  );
}

function BookingForm({
  resourceId,
  date,
  start,
  options,
  pending,
  onSubmit,
  onSeriesCreated,
}: {
  resourceId: string;
  date: string;
  start: Date;
  options: Date[];
  pending: boolean;
  onSubmit: (end: Date) => void;
  onSeriesCreated: (count: number, skipped: SeriesOccurrence[]) => void;
}) {
  const queryClient = useQueryClient();
  const [end, setEnd] = useState(options[0].getTime());
  const [repeat, setRepeat] = useState(false);
  const [days, setDays] = useState<DayOfWeek[]>([businessDayOfWeek(start)]);
  const [interval, setInterval] = useState(1);
  const [until, setUntil] = useState('');
  const [agendaChanged, setAgendaChanged] = useState(false);
  const weekday = businessDayOfWeek(start);
  const preview = useMutation({
    mutationFn: (input: SeriesInput) =>
      createReservation({ ...input, dryRun: true }),
  });
  const confirm = useMutation({
    mutationFn: (input: SeriesInput) => createReservation(input),
    onSuccess: (series) => {
      queryClient.invalidateQueries({ queryKey: reservationsKey });
      onSeriesCreated(series.reservations.length, series.skipped);
    },
    onError: (error, input) => {
      if (!isConflict(error)) return;
      // Alguém reservou entre a prévia e o envio: refaz a prévia e espera novo clique.
      setAgendaChanged(true);
      preview.mutate(previewInput(input));
    },
  });

  const seriesInput: SeriesInput = {
    resourceId,
    start,
    end: new Date(end),
    recurrence: {
      daysOfWeek: DAY_OPTIONS.map((option) => option.day).filter((day) =>
        days.includes(day),
      ),
      interval,
      until,
    },
  };
  const busy = preview.isPending || confirm.isPending;
  const hasConflict = (preview.data?.skipped.length ?? 0) > 0;
  /** Com conflito, "Reservar só as livres" só existe se sobrar alguma data. */
  const hasFreeDates = (preview.data?.reservations.length ?? 0) > 0;

  /** Qualquer mudança nos campos descarta a prévia, o erro e o aviso anteriores. */
  function edit(change: () => void) {
    preview.reset();
    confirm.reset();
    setAgendaChanged(false);
    change();
  }

  function confirmSeries(skipConflicts: boolean) {
    confirm.mutate({
      ...seriesInput,
      recurrence: skipConflicts
        ? { ...seriesInput.recurrence, skipConflicts: true }
        : seriesInput.recurrence,
    });
  }

  function toggleDay(day: DayOfWeek) {
    setDays((current) =>
      current.includes(day)
        ? current.filter((item) => item !== day)
        : [...current, day],
    );
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (repeat) {
          setAgendaChanged(false);
          preview.mutate(seriesInput);
        } else {
          onSubmit(new Date(end));
        }
      }}
    >
      <span>
        Início <strong>{formatTime(start)}</strong>
      </span>
      <label>
        Fim
        <select
          value={end}
          onChange={(event) => edit(() => setEnd(Number(event.target.value)))}
        >
          {options.map((option) => (
            <option key={option.getTime()} value={option.getTime()}>
              {formatTime(option)}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={repeat}
          onChange={(event) => edit(() => setRepeat(event.target.checked))}
        />
        Repetir
      </label>
      {repeat && (
        <div className={styles.recurrence}>
          <fieldset className={styles.days}>
            <legend>Dias da semana</legend>
            {DAY_OPTIONS.map(({ day, label }) => (
              <label key={day} className={styles.check}>
                <input
                  type="checkbox"
                  checked={days.includes(day)}
                  disabled={day === weekday}
                  onChange={() => edit(() => toggleDay(day))}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <label>
            A cada
            <select
              value={interval}
              onChange={(event) =>
                edit(() => setInterval(Number(event.target.value)))
              }
            >
              {[1, 2, 3, 4].map((weeks) => (
                <option key={weeks} value={weeks}>
                  {weeks === 1 ? '1 semana' : `${weeks} semanas`}
                </option>
              ))}
            </select>
          </label>
          <label>
            Até
            <input
              type="date"
              value={until}
              min={date}
              max={addDaysToDate(date, MAX_SERIES_DAYS)}
              onChange={(event) => edit(() => setUntil(event.target.value))}
            />
          </label>
        </div>
      )}
      {repeat ? (
        <button
          type="submit"
          className={styles.primary}
          disabled={!until || busy}
        >
          Ver datas
        </button>
      ) : (
        <button type="submit" className={styles.primary} disabled={pending}>
          Reservar
        </button>
      )}
      {repeat && preview.data && (
        <div className={styles.preview}>
          <ul className={styles.dates}>
            {[
              ...preview.data.reservations.map((item) => ({
                ...item,
                conflict: false,
              })),
              ...preview.data.skipped.map((item) => ({
                ...item,
                conflict: true,
              })),
            ]
              .sort((a, b) => a.start.getTime() - b.start.getTime())
              .map((item) => (
                <li
                  key={item.start.getTime()}
                  className={item.conflict ? styles.conflict : undefined}
                >
                  <span>{occurrenceLabel(item)}</span>
                  {item.conflict && (
                    <span className={styles.conflictTag}>Em conflito</span>
                  )}
                </li>
              ))}
          </ul>
          {hasConflict ? (
            <div className={styles.actions}>
              {hasFreeDates && (
                <button
                  type="button"
                  className={styles.primary}
                  disabled={busy}
                  onClick={() => confirmSeries(true)}
                >
                  Reservar só as livres
                </button>
              )}
              <button type="button" onClick={() => preview.reset()}>
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={styles.primary}
              disabled={busy}
              onClick={() => confirmSeries(false)}
            >
              Confirmar série
            </button>
          )}
        </div>
      )}
      {agendaChanged && (
        <Message>
          A agenda mudou desde a prévia. Confira as datas atualizadas e confirme
          de novo.
        </Message>
      )}
      {preview.error && <ErrorMessage error={preview.error} />}
      {confirm.error && !isConflict(confirm.error) && (
        <ErrorMessage error={confirm.error} />
      )}
    </form>
  );
}

function occurrenceLabel(occurrence: SeriesOccurrence) {
  return `${formatDate(occurrence.start)} ${formatTime(occurrence.start)}–${formatTime(occurrence.end)}`;
}

/** Prévia com a mesma recorrência, sem `skipConflicts` (o `dryRun` nunca pula). */
function previewInput(input: SeriesInput): SeriesInput {
  const { daysOfWeek, interval, until } = input.recurrence;
  return { ...input, recurrence: { daysOfWeek, interval, until } };
}

function isConflict(error: Error) {
  return error instanceof ApiError && error.statusCode === 409;
}
