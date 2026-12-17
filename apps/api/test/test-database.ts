/**
 * Banco usado pelos testes de integração. Fica separado do `dev.db` do aluno:
 * a configuração do Vitest força esta URL, então os testes nunca abrem o `dev.db`.
 */
export const TEST_DATABASE_URL = 'file:./test.db';
