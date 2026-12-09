import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { resourcesQuery } from '../api/queries';
import type { ResourceType } from '../api/types';
import { ErrorMessage, Message } from '../components/Message';
import { todayInBusinessTz } from '../time';
import styles from './ResourcesPage.module.css';

const FILTERS: { label: string; type?: ResourceType }[] = [
  { label: 'Todos' },
  { label: 'Salas', type: 'ROOM' },
  { label: 'Equipamentos', type: 'EQUIPMENT' },
];

const TYPE_LABEL: Record<ResourceType, string> = {
  ROOM: 'Sala',
  EQUIPMENT: 'Equipamento',
};

export function ResourcesPage() {
  const [filter, setFilter] = useState(FILTERS[0]);
  const resources = useQuery(resourcesQuery(filter.type));
  const today = todayInBusinessTz();

  return (
    <>
      <h1>Recursos</h1>
      <div
        className={styles.filters}
        role="group"
        aria-label="Filtrar por tipo"
      >
        {FILTERS.map((option) => (
          <button
            key={option.label}
            type="button"
            aria-pressed={option === filter}
            onClick={() => setFilter(option)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {resources.error ? (
        <ErrorMessage error={resources.error}>
          Não foi possível carregar os recursos.
        </ErrorMessage>
      ) : !resources.data ? (
        <Message>Carregando…</Message>
      ) : resources.data.length === 0 ? (
        <Message>Nenhum recurso encontrado.</Message>
      ) : (
        <ul className={styles.list}>
          {resources.data.map((resource) => (
            <li key={resource.id} className={styles.item}>
              <div>
                <h2>{resource.name}</h2>
                <p className={styles.meta}>
                  {[
                    TYPE_LABEL[resource.type],
                    resource.capacity !== null &&
                      `${resource.capacity} pessoas`,
                    resource.location,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {resource.description && <p>{resource.description}</p>}
              </div>
              <Link
                className={styles.action}
                to={`/agenda?${new URLSearchParams({ resourceId: resource.id, date: today })}`}
              >
                Ver agenda
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
