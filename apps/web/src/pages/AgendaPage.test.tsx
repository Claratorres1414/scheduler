import { screen, waitFor } from '@testing-library/react';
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
