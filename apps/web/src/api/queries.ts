import { queryOptions } from '@tanstack/react-query';
import {
  getAvailableRooms,
  getMyReservations,
  getResourceReservations,
  getResources,
  getUsers,
  type RoomSearch,
} from './client';
import type { ReservationScope, ResourceType } from './types';

export const usersQuery = queryOptions({
  queryKey: ['users'],
  queryFn: getUsers,
});

export const resourcesQuery = (type?: ResourceType) =>
  queryOptions({
    queryKey: ['resources', type ?? 'ALL'],
    queryFn: () => getResources(type),
  });

export const reservationsKey = ['reservations'];

export const resourceReservationsQuery = (resourceId: string, date: string) =>
  queryOptions({
    queryKey: [...reservationsKey, 'resource', resourceId, date],
    queryFn: () => getResourceReservations(resourceId, date),
  });

export const myReservationsQuery = (scope: ReservationScope) =>
  queryOptions({
    queryKey: [...reservationsKey, 'mine', scope],
    queryFn: () => getMyReservations(scope),
  });

export const availableRoomsQuery = (search: RoomSearch) =>
  queryOptions({
    queryKey: [
      ...reservationsKey,
      'available-rooms',
      search.date,
      search.start,
      search.end,
      search.people,
    ],
    queryFn: () => getAvailableRooms(search),
  });
