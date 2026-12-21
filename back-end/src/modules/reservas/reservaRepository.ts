import db from '../../config/db.ts';
import type { Conexao } from '../../config/transacao.ts';
import { FUSO_RESTAURANTE } from './reservaRegras.ts';

export const STATUS_RESERVA = ['pendente', 'confirmada', 'cancelada'] as const;
export type StatusReserva = (typeof STATUS_RESERVA)[number];

export interface Reserva {
  id: number;
  clienteId: number;
  numeroPessoas: number;
  dataHora: Date;
  status: StatusReserva;
  observacoes: string | null;
}

export type NovaReserva = Omit<Reserva, 'id' | 'status'>;
export type ReservaResumo = Omit<Reserva, 'clienteId'> & { nomeCliente: string };

/**
 * Quais reservas a consulta alcança: as de um cliente ou as de todos.
 * O filtro fica no SQL, então uma reserva de outra pessoa nem chega a ser lida.
 */
export type Alcance = { clienteId: number } | 'todas';

const filtroDeCliente = (alcance: Alcance) => (alcance === 'todas' ? null : alcance.clienteId);

const reservaRepository = {
  async criar({ clienteId, numeroPessoas, dataHora, observacoes }: NovaReserva, conexao: Conexao): Promise<number> {
    const { rows } = await conexao.query<{ id: number }>(
      'INSERT INTO reservas (cliente_id, numero_pessoas, data_hora, observacoes) VALUES ($1, $2, $3, $4) RETURNING id',
      [clienteId, numeroPessoas, dataHora, observacoes],
    );
    return rows[0].id;
  },

  async listar(alcance: Alcance): Promise<ReservaResumo[]> {
    const { rows } = await db.query<ReservaResumo>(
      `SELECT r.id, r.numero_pessoas AS "numeroPessoas", r.data_hora AS "dataHora", r.status, r.observacoes,
              u.nome AS "nomeCliente"
       FROM reservas r
       JOIN clientes c ON c.id = r.cliente_id
       JOIN usuarios u ON u.id = c.usuario_id
       WHERE $1::int IS NULL OR r.cliente_id = $1
       ORDER BY r.data_hora`,
      [filtroDeCliente(alcance)],
    );
    return rows;
  },

  /** Bloqueia a reserva até o fim da transação, para duas alterações não se sobrescreverem. */
  async buscarParaAlterar(alcance: Alcance, id: number, conexao: Conexao): Promise<Reserva | undefined> {
    const { rows } = await conexao.query<Reserva>(
      `SELECT id, cliente_id AS "clienteId", numero_pessoas AS "numeroPessoas", data_hora AS "dataHora", status,
              observacoes
       FROM reservas
       WHERE id = $1 AND ($2::int IS NULL OR cliente_id = $2)
       FOR UPDATE`,
      [id, filtroDeCliente(alcance)],
    );
    return rows[0];
  },

  /** O dia é o do calendário do restaurante, não o do servidor. */
  async existeAtivaNoDia(
    { clienteId, dataHora, id }: Pick<Reserva, 'clienteId' | 'dataHora'> & { id?: number },
    conexao: Conexao,
  ): Promise<boolean> {
    const { rows } = await conexao.query(
      `SELECT 1 FROM reservas
       WHERE cliente_id = $1
         AND (data_hora AT TIME ZONE $3)::date = ($2::timestamptz AT TIME ZONE $3)::date
         AND status <> 'cancelada'
         AND id IS DISTINCT FROM $4::int
       LIMIT 1`,
      [clienteId, dataHora, FUSO_RESTAURANTE, id],
    );
    return rows.length > 0;
  },

  async salvar({ id, numeroPessoas, dataHora, status, observacoes }: Reserva, conexao: Conexao): Promise<void> {
    await conexao.query(
      'UPDATE reservas SET numero_pessoas = $2, data_hora = $3, status = $4, observacoes = $5 WHERE id = $1',
      [id, numeroPessoas, dataHora, status, observacoes],
    );
  },

  async excluir(alcance: Alcance, id: number): Promise<boolean> {
    const { rowCount } = await db.query('DELETE FROM reservas WHERE id = $1 AND ($2::int IS NULL OR cliente_id = $2)', [
      id,
      filtroDeCliente(alcance),
    ]);
    return (rowCount ?? 0) > 0;
  },
};

export default reservaRepository;
