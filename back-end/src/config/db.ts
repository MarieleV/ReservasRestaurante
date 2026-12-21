import pg from 'pg';
import env from './env.ts';

const pool = new pg.Pool(env.database);

// Sem este tratamento, a queda de uma conexão ociosa derrubaria o processo.
pool.on('error', (err) => console.error('Conexão ociosa com o banco perdida:', err.message));

export default pool;
