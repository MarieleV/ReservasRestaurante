// Uso: tsx scripts/migrate.ts [up|down]
import path from 'node:path';
import { runner } from 'node-pg-migrate';
import env from '../src/config/env.ts';
import { mensagemDoErro } from '../src/errors/mensagemDoErro.ts';

const direction = process.argv[2] === 'down' ? 'down' : 'up';

runner({
  databaseUrl: env.database,
  dir: path.join(import.meta.dirname, '..', 'migrations'),
  migrationsTable: 'pgmigrations',
  direction,
  count: direction === 'down' ? 1 : Infinity,
  log: () => {},
})
  .then((migrations) => {
    const verbo = direction === 'down' ? 'Desfeita' : 'Aplicada';
    if (migrations.length === 0) console.log('Nenhuma migration pendente.');
    for (const { name } of migrations) console.log(`${verbo}: ${name}`);
  })
  .catch((err) => {
    console.error('Falha nas migrations:', mensagemDoErro(err));
    process.exitCode = 1;
  });
