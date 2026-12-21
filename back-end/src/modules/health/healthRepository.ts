import db from '../../config/db.ts';

const TEMPO_LIMITE_MS = 2000;

/** Falha se o banco não responder dentro do tempo limite. */
export async function verificarBanco(): Promise<void> {
  const consulta = { text: 'SELECT 1', query_timeout: TEMPO_LIMITE_MS };
  await db.query(consulta);
}
