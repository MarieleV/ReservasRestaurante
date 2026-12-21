import type pg from 'pg';
import db from './db.ts';

/** O pool ou a conexão de uma transação em andamento. */
export type Conexao = Pick<pg.ClientBase, 'query'>;

/** Grava tudo o que `operacao` fizer com a conexão recebida, ou nada, se ela falhar. */
export async function emTransacao<Resultado>(operacao: (conexao: Conexao) => Promise<Resultado>): Promise<Resultado> {
  const conexao = await db.connect();
  let conexaoPerdida = false;
  try {
    await conexao.query('BEGIN');
    const resultado = await operacao(conexao);
    await conexao.query('COMMIT');
    return resultado;
  } catch (err) {
    // Se nem o ROLLBACK funcionar, a conexão é descartada, e o PostgreSQL desfaz a transação.
    await conexao.query('ROLLBACK').catch(() => (conexaoPerdida = true));
    throw err;
  } finally {
    conexao.release(conexaoPerdida);
  }
}
