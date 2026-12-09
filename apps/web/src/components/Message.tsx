import type { ReactNode } from 'react';
import { ApiError } from '../api/types';
import styles from './Message.module.css';

type Tone = 'info' | 'success' | 'error';

export function Message({
  tone = 'info',
  children,
}: {
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <p
      className={`${styles.message} ${styles[tone]}`}
      role={tone === 'info' ? undefined : 'status'}
    >
      {children}
    </p>
  );
}

export function ErrorMessage({
  error,
  children,
}: {
  error: Error;
  children?: ReactNode;
}) {
  return (
    <Message tone="error">
      {children ?? error.message}
      {error instanceof ApiError && error.traceId && (
        <span className={styles.trace}>traceId: {error.traceId}</span>
      )}
    </Message>
  );
}
