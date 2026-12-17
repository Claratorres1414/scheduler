import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApi } from '../test/fetch';
import { renderWithProviders } from '../test/render';
import { MyReservationsPage } from './MyReservationsPage';

// Terça 2027-01-05, 10:00 em São Paulo: a reserva de quarta 14:00 ainda não começou.
const NOW = new Date('2027-01-05T13:00:00Z');

const UPCOMING_RESERVATION = {
  id: 'res-1',
  resource: { id: 'room-1', name: 'Sala Atlântico', type: 'ROOM' },
  user: { id: 'user-1', name: 'Ana' },
  start: '2027-01-06T17:00:00.000Z',
  end: '2027-01-06T18:00:00.000Z',
  status: 'CONFIRMED',
  createdAt: '2027-01-05T12:00:00.000Z',
  cancelledAt: null,
  seriesId: null,
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

describe('MyReservationsPage (caracterização do cancelamento)', () => {
  it('lista a reserva e cancela ao confirmar a caixa de diálogo', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const api = mockApi({
      'GET /api/me/reservations': { body: [UPCOMING_RESERVATION] },
      'POST /api/reservations/:id/cancel': {
        body: {
          ...UPCOMING_RESERVATION,
          status: 'CANCELLED',
          cancelledAt: '2027-01-05T13:01:00.000Z',
        },
      },
    });
    renderWithProviders(<MyReservationsPage />, {
      route: '/minhas-reservas',
    });
    const user = userEvent.setup();

    expect(await screen.findByText('Sala Atlântico')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(confirm).toHaveBeenCalledWith(
      'Cancelar a reserva de Sala Atlântico?',
    );
    await waitFor(() =>
      expect(api.calls).toContainEqual(
        expect.objectContaining({
          method: 'POST',
          path: '/api/reservations/res-1/cancel',
        }),
      ),
    );
  });

  it('não cancela quando a confirmação é recusada', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const api = mockApi({
      'GET /api/me/reservations': { body: [UPCOMING_RESERVATION] },
    });
    renderWithProviders(<MyReservationsPage />, {
      route: '/minhas-reservas',
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Cancelar' }));

    expect(
      api.calls.some((call) => call.method === 'POST'),
    ).toBe(false);
  });
});
