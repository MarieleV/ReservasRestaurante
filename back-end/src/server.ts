import { criarApp } from './app.ts';
import db from './config/db.ts';
import env from './config/env.ts';
import logger from './config/logger.ts';
import { verificarBanco } from './modules/health/healthRepository.ts';

async function iniciar() {
  try {
    await verificarBanco();
  } catch (err) {
    logger.fatal({ err }, 'Não foi possível conectar ao banco de dados');
    process.exit(1);
  }

  const server = criarApp(logger).listen(env.port, (err) => {
    if (err) {
      logger.fatal({ err }, 'Não foi possível iniciar o servidor');
      process.exit(1);
    }
    logger.info(`API disponível em http://localhost:${env.port}/api`);
  });

  // Termina as requisições em andamento antes de encerrar.
  const encerrar = () => server.close(() => db.end());
  process.once('SIGTERM', encerrar);
  process.once('SIGINT', encerrar);
}

iniciar();
