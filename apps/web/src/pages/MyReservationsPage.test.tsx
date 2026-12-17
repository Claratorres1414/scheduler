import { screen, waitFor, within } from '@testing-library/react';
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

const SERIES_ID = 'series-1';
const SERIES_RESOURCE = { id: 'room-1', name: 'Sala Atlântico', type: 'ROOM' };
const SERIES_USER = { id: 'user-1', name: 'Ana' };
// Terças e quintas, 14:00–15:00 em São Paulo (17:00–18:00 UTC), três semanas.
const OCCURRENCE_DATES = [
  '2027-01-07',
  '2027-01-12',
  '2027-01-14',
  '2027-01-19',
  '2027-01-21',
  '2027-01-26',
];

function occurrence(
  index: number,
  status = 'CONFIRMED',
  date = OCCURRENCE_DATES[index],
) {
  return {
    id: `occ-${index + 1}`,
    resource: SERIES_RESOURCE,
    user: SERIES_USER,
    start: `${date}T17:00:00.000Z`,
    end: `${date}T18:00:00.000Z`,
    status,
    createdAt: '2027-01-05T12:00:00.000Z',
    cancelledAt: status === 'CANCELLED' ? '2027-01-05T13:01:00.000Z' : null,
    seriesId: SERIES_ID,
  };
}

const SERIES_OCCURRENCES = OCCURRENCE_DATES.map((_, index) =>
  occurrence(index),
);

function seriesBody(reservations: unknown[]) {
  return {
    id: SERIES_ID,
    resource: SERIES_RESOURCE,
    user: SERIES_USER,
    daysOfWeek: ['TUE', 'THU'],
    interval: 1,
    until: '2027-01-26',
    reservations,
    skipped: [],
  };
}

function itemAt(index: number) {
  return screen.getAllByRole('listitem')[index];
}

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

    expect(api.calls.some((call) => call.method === 'POST')).toBe(false);
  });
});

describe('MyReservationsPage (série recorrente)', () => {
  it('mostra o selo "Série" só nas reservas que têm seriesId', async () => {
    mockApi({
      'GET /api/me/reservations': {
        body: [UPCOMING_RESERVATION, ...SERIES_OCCURRENCES],
      },
    });
    renderWithProviders(<MyReservationsPage />, {
      route: '/minhas-reservas',
    });

    await screen.findAllByRole('listitem');

    expect(screen.getAllByText('Série')).toHaveLength(6);
    expect(within(itemAt(0)).queryByText('Série')).not.toBeInTheDocument();
  });

  it('mostra os três botões só em ocorrência de série futura e confirmada', async () => {
    mockApi({
      'GET /api/me/reservations': {
        body: [
          UPCOMING_RESERVATION,
          occurrence(1),
          occurrence(0, 'CONFIRMED', '2027-01-04'),
          occurrence(2, 'CANCELLED'),
        ],
      },
    });
    renderWithProviders(<MyReservationsPage />, {
      route: '/minhas-reservas',
    });

    await screen.findAllByRole('listitem');

    expect(
      within(itemAt(0))
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Cancelar']);
    expect(
      within(itemAt(1)).getByRole('button', { name: 'Cancelar esta' }),
    ).toBeInTheDocument();
    expect(
      within(itemAt(1)).getByRole('button', { name: 'Esta e as próximas' }),
    ).toBeInTheDocument();
    expect(
      within(itemAt(1)).getByRole('button', { name: 'Série inteira' }),
    ).toBeInTheDocument();
    expect(within(itemAt(2)).queryAllByRole('button')).toHaveLength(0);
    expect(within(itemAt(3)).queryAllByRole('button')).toHaveLength(0);
    expect(within(itemAt(3)).getByText('Cancelada')).toBeInTheDocument();
  });

  it('"Cancelar esta" cancela só a ocorrência pelo endpoint avulso', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const api = mockApi({
      'GET /api/me/reservations': { body: SERIES_OCCURRENCES },
      'POST /api/reservations/:id/cancel': {
        body: { ...occurrence(1, 'CANCELLED') },
      },
    });
    renderWithProviders(<MyReservationsPage />, {
      route: '/minhas-reservas',
    });
    const user = userEvent.setup();

    await user.click(
      await within(await waitForItem(1)).findByRole('button', {
        name: 'Cancelar esta',
      }),
    );

    await waitFor(() =>
      expect(api.calls).toContainEqual(
        expect.objectContaining({
          method: 'POST',
          path: '/api/reservations/occ-2/cancel',
        }),
      ),
    );
    expect(api.calls.some((call) => call.path.includes('/series/'))).toBe(
      false,
    );
  });

  it('"Esta e as próximas" envia from com a data de São Paulo da ocorrência', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const api = mockApi({
      'GET /api/me/reservations': { body: SERIES_OCCURRENCES },
      'POST /api/reservations/series/:id/cancel': {
        body: seriesBody(
          OCCURRENCE_DATES.map((_, index) =>
            occurrence(index, index >= 3 ? 'CANCELLED' : 'CONFIRMED'),
          ),
        ),
      },
    });
    renderWithProviders(<MyReservationsPage />, {
      route: '/minhas-reservas',
    });
    const user = userEvent.setup();

    // Quarta ocorrência: terça 2027-01-19, 14:00 em São Paulo.
    await user.click(
      await within(await waitForItem(3)).findByRole('button', {
        name: 'Esta e as próximas',
      }),
    );

    await waitFor(() =>
      expect(api.calls).toContainEqual(
        expect.objectContaining({
          method: 'POST',
          path: `/api/reservations/series/${SERIES_ID}/cancel`,
        }),
      ),
    );
    const call = api.calls.find((item) => item.path.includes('/series/'));
    expect(call?.search.get('from')).toBe('2027-01-19');
  });

  it('"Série inteira" cancela a série sem from', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const api = mockApi({
      'GET /api/me/reservations': { body: SERIES_OCCURRENCES },
      'POST /api/reservations/series/:id/cancel': {
        body: seriesBody(
          OCCURRENCE_DATES.map((_, index) => occurrence(index, 'CANCELLED')),
        ),
      },
    });
    renderWithProviders(<MyReservationsPage />, {
      route: '/minhas-reservas',
    });
    const user = userEvent.setup();

    await user.click(
      await within(await waitForItem(2)).findByRole('button', {
        name: 'Série inteira',
      }),
    );

    await waitFor(() =>
      expect(api.calls).toContainEqual(
        expect.objectContaining({
          method: 'POST',
          path: `/api/reservations/series/${SERIES_ID}/cancel`,
        }),
      ),
    );
    const call = api.calls.find((item) => item.path.includes('/series/'));
    expect(call?.search.has('from')).toBe(false);
  });

  it('não chama a API em nenhuma das três formas quando a confirmação é recusada', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const api = mockApi({
      'GET /api/me/reservations': { body: SERIES_OCCURRENCES },
    });
    renderWithProviders(<MyReservationsPage />, {
      route: '/minhas-reservas',
    });
    const user = userEvent.setup();
    const item = await waitForItem(1);

    for (const name of [
      'Cancelar esta',
      'Esta e as próximas',
      'Série inteira',
    ]) {
      await user.click(within(item).getByRole('button', { name }));
    }

    expect(confirm).toHaveBeenCalledTimes(3);
    expect(api.calls.some((call) => call.method === 'POST')).toBe(false);
  });
});

/** Espera a lista carregar e devolve o item de índice `index` (0-based). */
async function waitForItem(index: number) {
  await screen.findAllByRole('listitem');
  return itemAt(index);
}
