import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { NavLink, Outlet } from 'react-router';
import { setCurrentUserId, useCurrentUserId } from '../api/currentUser';
import { usersQuery } from '../api/queries';
import { ErrorMessage, Message } from './Message';
import styles from './Layout.module.css';

const NAV = [
  { to: '/recursos', label: 'Recursos' },
  { to: '/agenda', label: 'Agenda' },
  { to: '/encontrar-sala', label: 'Encontrar sala' },
  { to: '/minhas-reservas', label: 'Minhas reservas' },
];

export function Layout() {
  const queryClient = useQueryClient();
  const users = useQuery(usersQuery);
  const userId = useCurrentUserId();
  const currentUser = users.data?.find((user) => user.id === userId);
  const fallbackUserId = users.data?.[0]?.id;

  useEffect(() => {
    if (!currentUser && fallbackUserId) setCurrentUserId(fallbackUserId);
  }, [currentUser, fallbackUserId]);

  function selectUser(id: string) {
    setCurrentUserId(id);
    queryClient.resetQueries({
      predicate: (query) => query.queryKey[0] !== usersQuery.queryKey[0],
    });
  }

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <span className={styles.brand}>Scheduler</span>
        <nav className={styles.nav}>
          {NAV.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                isActive ? styles.active : undefined
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <label className={styles.user}>
          Usuário
          <select
            value={currentUser?.id ?? ''}
            onChange={(event) => selectUser(event.target.value)}
            disabled={!currentUser}
          >
            {users.data?.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
        </label>
      </header>
      <main className={styles.main}>
        {currentUser ? (
          <Outlet key={currentUser.id} />
        ) : users.error ? (
          <ErrorMessage error={users.error}>
            Não foi possível carregar os usuários.
          </ErrorMessage>
        ) : users.data?.length === 0 ? (
          <Message>Nenhum usuário cadastrado.</Message>
        ) : (
          <Message>Carregando…</Message>
        )}
      </main>
    </div>
  );
}
