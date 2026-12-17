import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApi } from '../test/fetch';
import { renderWithProviders } from '../test/render';
import { AgendaPage } from './AgendaPage';

// Terça 2027-01-05, 10:00 em São Paulo: os horários da tarde estão livres.
const NOW = new Date('2027-01-05T13:00:00Z');
const AGENDA_ROUTE = '/agenda?resourceId=room-1&date=2027-01-05';

const ROOM = {
  id: 'room-1',
  type: 'ROOM',
  name: 'Sala Atlântico',
  description: null,
  capacity: 6,
  location: null,
};

const CREATED_RESERVATION = {
  id: 'res-1',
  resource: { id: 'room-1', name: 'Sala Atlântico', type: 'ROOM' },
  user: { id: 'user-1', name: 'Ana' },
  start: '2027-01-05T17:00:00.000Z',
  end: '2027-01-05T17:30:00.000Z',
  status: 'CONFIRMED',
  createdAt: '2027-01-05T13:00:00.000Z',
  cancelledAt: null,
  seriesId: null,
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

describe('AgendaPage (caracterização do diálogo de reserva)', () => {
  it('reserva um horário livre e envia start e end em ISO', async () => {
    const api = mockApi({
      'GET /api/resources': { body: [ROOM] },
      'GET /api/resources/room-1/reservations': { body: [] },
      'POST /api/reservations': { status: 201, body: CREATED_RESERVATION },
    });
    renderWithProviders(<AgendaPage />, { route: AGENDA_ROUTE });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /^14:00/ }));
    expect(screen.getByLabelText('Fim')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reservar' }));

    expect(await screen.findByText('Reserva confirmada')).toBeInTheDocument();
    const post = api.calls.find(
      (call) => call.method === 'POST' && call.path === '/api/reservations',
    );
    expect(post?.body).toEqual({
      resourceId: 'room-1',
      start: '2027-01-05T17:00:00.000Z',
      end: '2027-01-05T17:30:00.000Z',
    });
  });

  it('mostra a mensagem de horário já reservado quando a API responde 409', async () => {
    mockApi({
      'GET /api/resources': { body: [ROOM] },
      'GET /api/resources/room-1/reservations': { body: [] },
      'POST /api/reservations': {
        status: 409,
        body: {
          statusCode: 409,
          error: 'Conflict',
          message: 'Resource already booked for this time range',
        },
      },
    });
    renderWithProviders(<AgendaPage />, { route: AGENDA_ROUTE });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /^14:00/ }));
    await user.click(screen.getByRole('button', { name: 'Reservar' }));

    expect(
      await screen.findByText(
        'Este horário acabou de ser reservado por outra pessoa.',
      ),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText('Reserva confirmada')).not.toBeInTheDocument(),
    );
  });
});

const SERIES_BODY = {
  daysOfWeek: ['TUE'],
  interval: 1,
  until: '2027-01-19',
};

const OCCURRENCE_1 = {
  start: '2027-01-05T17:00:00.000Z',
  end: '2027-01-05T17:30:00.000Z',
};
const OCCURRENCE_2 = {
  start: '2027-01-12T17:00:00.000Z',
  end: '2027-01-12T17:30:00.000Z',
};
const OCCURRENCE_3 = {
  start: '2027-01-19T17:00:00.000Z',
  end: '2027-01-19T17:30:00.000Z',
};

const PREVIEW_FREE = {
  id: null,
  resource: { id: 'room-1', name: 'Sala Atlântico', type: 'ROOM' },
  user: { id: 'user-1', name: 'Ana' },
  ...SERIES_BODY,
  reservations: [OCCURRENCE_1, OCCURRENCE_2, OCCURRENCE_3],
  skipped: [],
};

const PREVIEW_WITH_CONFLICT = {
  ...PREVIEW_FREE,
  reservations: [OCCURRENCE_1, OCCURRENCE_3],
  skipped: [{ ...OCCURRENCE_2, reason: 'CONFLICT' }],
};

const CREATED_SERIES = {
  id: 'series-1',
  resource: { id: 'room-1', name: 'Sala Atlântico', type: 'ROOM' },
  user: { id: 'user-1', name: 'Ana' },
  ...SERIES_BODY,
  reservations: [OCCURRENCE_1, OCCURRENCE_2, OCCURRENCE_3].map(
    (occurrence, i) => ({
      id: `res-${i + 1}`,
      resource: { id: 'room-1', name: 'Sala Atlântico', type: 'ROOM' },
      user: { id: 'user-1', name: 'Ana' },
      ...occurrence,
      status: 'CONFIRMED',
      createdAt: '2027-01-05T13:00:00.000Z',
      cancelledAt: null,
      seriesId: 'series-1',
    }),
  ),
  skipped: [],
};

/** Mock de POST /api/reservations: prévia com `dryRun=true`, criação sem ele. */
function seriesApi(
  preview: unknown,
  create: { status?: number; body?: unknown } = {
    status: 201,
    body: CREATED_SERIES,
  },
) {
  return mockApi({
    'GET /api/resources': { body: [ROOM] },
    'GET /api/resources/room-1/reservations': { body: [] },
    'POST /api/reservations': (call) =>
      call.search.get('dryRun') === 'true'
        ? { status: 200, body: preview }
        : create,
  });
}

/** Abre o horário das 14:00, marca "Repetir" e põe a data final de 19/01. */
async function fillRecurrence(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /^14:00/ }));
  await user.click(screen.getByRole('checkbox', { name: 'Repetir' }));
  fireEvent.change(screen.getByLabelText('Até'), {
    target: { value: '2027-01-19' },
  });
}

describe('AgendaPage (Repetir: prévia e Confirmar série)', () => {
  it('"Repetir" mostra os controles, com o dia do horário marcado e travado e os limites de "Até"', async () => {
    seriesApi(PREVIEW_FREE);
    renderWithProviders(<AgendaPage />, { route: AGENDA_ROUTE });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /^14:00/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Repetir' }));

    const tuesday = screen.getByRole('checkbox', { name: 'Ter' });
    expect(tuesday).toBeChecked();
    expect(tuesday).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Seg' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Seg' })).toBeEnabled();
    expect(screen.getByLabelText('A cada')).toHaveValue('1');
    const until = screen.getByLabelText('Até');
    expect(until).toHaveAttribute('min', '2027-01-05');
    expect(until).toHaveAttribute('max', '2027-03-30');
    expect(
      screen.getByRole('button', { name: 'Ver datas' }),
    ).toBeInTheDocument();
  });

  it('"Ver datas" envia dryRun com a recorrência e lista as datas devolvidas', async () => {
    const api = seriesApi(PREVIEW_FREE);
    renderWithProviders(<AgendaPage />, { route: AGENDA_ROUTE });
    const user = userEvent.setup();

    await fillRecurrence(user);
    await user.click(screen.getByRole('button', { name: 'Ver datas' }));

    expect(
      await screen.findByText('05/01/2027 14:00–14:30'),
    ).toBeInTheDocument();
    expect(screen.getByText('12/01/2027 14:00–14:30')).toBeInTheDocument();
    expect(screen.getByText('19/01/2027 14:00–14:30')).toBeInTheDocument();
    const preview = api.calls.find((call) => call.method === 'POST');
    expect(preview?.search.get('dryRun')).toBe('true');
    expect(preview?.body).toEqual({
      resourceId: 'room-1',
      start: '2027-01-05T17:00:00.000Z',
      end: '2027-01-05T17:30:00.000Z',
      recurrence: { daysOfWeek: ['TUE'], interval: 1, until: '2027-01-19' },
    });
    expect(
      screen.getByRole('button', { name: 'Confirmar série' }),
    ).toBeInTheDocument();
  });

  it('prévia sem conflito: "Confirmar série" envia sem dryRun e mostra as reservas criadas com link para Minhas reservas', async () => {
    const api = seriesApi(PREVIEW_FREE);
    renderWithProviders(<AgendaPage />, { route: AGENDA_ROUTE });
    const user = userEvent.setup();

    await fillRecurrence(user);
    await user.click(screen.getByRole('button', { name: 'Ver datas' }));
    await user.click(
      await screen.findByRole('button', { name: 'Confirmar série' }),
    );

    expect(await screen.findByText(/3 reservas criadas/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Ver em Minhas reservas' }),
    ).toHaveAttribute('href', '/minhas-reservas');
    const posts = api.calls.filter((call) => call.method === 'POST');
    expect(posts).toHaveLength(2);
    expect(posts[1].search.has('dryRun')).toBe(false);
    expect(posts[1].body).toEqual({
      resourceId: 'room-1',
      start: '2027-01-05T17:00:00.000Z',
      end: '2027-01-05T17:30:00.000Z',
      recurrence: { daysOfWeek: ['TUE'], interval: 1, until: '2027-01-19' },
    });
  });

  it('prévia com datas em conflito destaca essas datas, não mostra "Confirmar série" e "Cancelar" fecha a prévia', async () => {
    seriesApi(PREVIEW_WITH_CONFLICT);
    renderWithProviders(<AgendaPage />, { route: AGENDA_ROUTE });
    const user = userEvent.setup();

    await fillRecurrence(user);
    await user.click(screen.getByRole('button', { name: 'Ver datas' }));

    const conflicting = (
      await screen.findByText('12/01/2027 14:00–14:30')
    ).closest('li');
    expect(conflicting).toHaveTextContent('Em conflito');
    expect(
      screen.getByText('05/01/2027 14:00–14:30').closest('li'),
    ).not.toHaveTextContent('Em conflito');
    expect(
      screen.queryByRole('button', { name: 'Confirmar série' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByText('Em conflito')).not.toBeInTheDocument();
    expect(
      screen.queryByText('05/01/2027 14:00–14:30'),
    ).not.toBeInTheDocument();
  });

  it('mudar um campo depois da prévia esconde a prévia', async () => {
    seriesApi(PREVIEW_FREE);
    renderWithProviders(<AgendaPage />, { route: AGENDA_ROUTE });
    const user = userEvent.setup();

    await fillRecurrence(user);
    await user.click(screen.getByRole('button', { name: 'Ver datas' }));
    expect(
      await screen.findByText('05/01/2027 14:00–14:30'),
    ).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('A cada'), '2');

    expect(
      screen.queryByText('05/01/2027 14:00–14:30'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Confirmar série' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Ver datas' }),
    ).toBeInTheDocument();
  });

  it('409 de série na confirmação lista as datas em conflito, em português', async () => {
    seriesApi(PREVIEW_FREE, {
      status: 409,
      body: {
        statusCode: 409,
        error: 'Conflict',
        message: 'One or more occurrences overlap a confirmed reservation',
        conflicts: [OCCURRENCE_2, OCCURRENCE_3],
      },
    });
    renderWithProviders(<AgendaPage />, { route: AGENDA_ROUTE });
    const user = userEvent.setup();

    await fillRecurrence(user);
    await user.click(screen.getByRole('button', { name: 'Ver datas' }));
    await user.click(
      await screen.findByRole('button', { name: 'Confirmar série' }),
    );

    expect(
      await screen.findByText(
        'Estas datas já estão reservadas: 12/01/2027 14:00–14:30, 19/01/2027 14:00–14:30',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        'Este horário acabou de ser reservado por outra pessoa.',
      ),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/reservas criadas/)).not.toBeInTheDocument();
  });
});
