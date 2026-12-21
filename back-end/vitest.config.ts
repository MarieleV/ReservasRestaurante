import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './test/globalSetup.ts',
    // Os arquivos compartilham o mesmo banco, então rodam um de cada vez.
    fileParallelism: false,
    env: {
      // Banco separado: os testes apagam todos os dados.
      DATABASE_URL: 'postgres://nobre:nobre@localhost:5433/nobre_test',
      DATABASE_SSL: 'false',
      JWT_SECRET: 'segredo-usado-somente-nos-testes-automatizados',
      LOG_LEVEL: 'silent',
      // A regra de horário ainda usa o fuso do processo, e o do CI é UTC.
      TZ: 'America/Sao_Paulo',
    },
  },
});
