import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { AgendaPage } from './pages/AgendaPage';
import { FindRoomPage } from './pages/FindRoomPage';
import { MyReservationsPage } from './pages/MyReservationsPage';
import { ResourcesPage } from './pages/ResourcesPage';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="recursos" element={<ResourcesPage />} />
            <Route path="agenda" element={<AgendaPage />} />
            <Route path="encontrar-sala" element={<FindRoomPage />} />
            <Route path="minhas-reservas" element={<MyReservationsPage />} />
            <Route path="*" element={<Navigate to="/recursos" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
