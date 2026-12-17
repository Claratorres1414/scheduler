import { vi } from 'vitest';

export interface ApiCall {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
}

export interface ApiResponse {
  status?: number;
  body?: unknown;
}

export type ApiHandler = ApiResponse | ((call: ApiCall) => ApiResponse);

/**
 * Rotas no formato `'MÉTODO /api/caminho'`. Segmentos `:nome` casam qualquer
 * valor. A query string não entra na comparação e fica em `call.search`.
 */
export type ApiRoutes = Record<string, ApiHandler>;

export interface MockApi {
  calls: ApiCall[];
  fetch: ReturnType<typeof vi.fn>;
}

export function mockApi(routes: ApiRoutes): MockApi {
  const calls: ApiCall[] = [];
  const compiled = Object.entries(routes).map(([key, handler]) => {
    const [method, pattern] = key.split(' ');
    const regex = new RegExp(
      `^${pattern.replace(/:[^/]+/g, '[^/]+').replace(/\//g, '\\/')}$`,
    );
    return { method, regex, handler };
  });

  const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const method = (init?.method ?? 'GET').toUpperCase();
    const call: ApiCall = {
      method,
      path: url.pathname,
      search: url.searchParams,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(call);

    const route = compiled.find(
      (candidate) =>
        candidate.method === method && candidate.regex.test(url.pathname),
    );
    const result: ApiResponse = route
      ? typeof route.handler === 'function'
        ? route.handler(call)
        : route.handler
      : {
          status: 404,
          body: {
            statusCode: 404,
            error: 'Not Found',
            message: `No mock for ${method} ${url.pathname}`,
          },
        };

    return new Response(
      result.body === undefined ? null : JSON.stringify(result.body),
      {
        status: result.status ?? 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  });

  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetch: fetchMock };
}
