const { Pool } = require('pg');
const env = require('./env');

const pool = new Pool(env.database);

// Sem este tratamento, a queda de uma conexão ociosa derrubaria o processo.
pool.on('error', (err) => console.error('Conexão ociosa com o banco perdida:', err.message));

module.exports = pool;
