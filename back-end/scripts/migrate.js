// Uso: node scripts/migrate.js [up|down]
const path = require('node:path');
const { runner } = require('node-pg-migrate');
const env = require('../src/config/env');

const direction = process.argv[2] === 'down' ? 'down' : 'up';

runner({
  databaseUrl: env.database,
  dir: path.join(__dirname, '..', 'migrations'),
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
    console.error('Falha nas migrations:', err.message || err.code);
    process.exitCode = 1;
  });
