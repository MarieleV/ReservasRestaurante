import path from 'node:path';
import { runner } from 'node-pg-migrate';
import pg from 'pg';

const SERVIDOR = 'postgres://nobre:nobre@localhost:5433';

/** Recria o banco de testes e aplica as migrations do zero. */
export default async function setup() {
  const client = new pg.Client({ connectionString: `${SERVIDOR}/nobre` });
  try {
    await client.connect();
  } catch (err) {
    throw new Error('Banco indisponível. Rode "docker compose up -d --wait" na raiz do repositório.', { cause: err });
  }
  await client.query('DROP DATABASE IF EXISTS nobre_test WITH (FORCE)');
  await client.query('CREATE DATABASE nobre_test');
  await client.end();

  await runner({
    databaseUrl: `${SERVIDOR}/nobre_test`,
    dir: path.resolve('migrations'),
    migrationsTable: 'pgmigrations',
    direction: 'up',
    log: () => {},
  });
}
