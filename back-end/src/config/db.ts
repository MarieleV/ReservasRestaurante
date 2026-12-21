import pg from 'pg';
import env from './env.ts';
import logger from './logger.ts';

// Sem limite, uma requisição esperaria para sempre por um banco que não responde.
const pool = new pg.Pool({ ...env.database, connectionTimeoutMillis: 5000 });

// Sem este tratamento, a queda de uma conexão ociosa derrubaria o processo.
pool.on('error', (err) => logger.error({ err }, 'Conexão ociosa com o banco perdida'));

export default pool;
