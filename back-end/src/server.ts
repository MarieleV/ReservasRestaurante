import env from './config/env.ts';
import db from './config/db.ts';
import app from './app.ts';
import { mensagemDoErro } from './errors/mensagemDoErro.ts';

async function iniciar() {
  try {
    await db.query('SELECT 1');
  } catch (err) {
    console.error('Não foi possível conectar ao banco de dados:', mensagemDoErro(err));
    process.exit(1);
  }

  const server = app.listen(env.port, (err) => {
    if (err) {
      console.error('Não foi possível iniciar o servidor:', err.message);
      process.exit(1);
    }
    console.log(`API disponível em http://localhost:${env.port}/api`);
  });

  // Termina as requisições em andamento antes de encerrar.
  const encerrar = () => server.close(() => db.end());
  process.once('SIGTERM', encerrar);
  process.once('SIGINT', encerrar);
}

iniciar();
