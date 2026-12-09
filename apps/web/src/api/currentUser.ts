import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'scheduler.userId';
const listeners = new Set<() => void>();

export function getCurrentUserId(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

export function setCurrentUserId(id: string) {
  localStorage.setItem(STORAGE_KEY, id);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useCurrentUserId() {
  return useSyncExternalStore(subscribe, getCurrentUserId);
}
