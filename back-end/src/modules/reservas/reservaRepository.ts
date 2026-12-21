import db from '../../config/db.ts';
import type { Conexao } from '../../config/transacao.ts';
import type { Papel } from '../auth/usuarioAutenticado.ts';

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

export interface EventoReserva {
  reservaId: number;
  /** Vazio na criação. */
  statusAnterior: StatusReserva | null;
  statusNovo: StatusReserva;
  autor: Papel;
}

/** Separa estes bloqueios de outros que o sistema venha a usar. */
const BLOQUEIO_DE_HORARIO = 1;
const MS_POR_MINUTO = 60_000;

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

  /** Faz as transações do mesmo horário esperarem a vez. O PostgreSQL libera o bloqueio no fim da transação. */
  async bloquearHorario(dataHora: Date, conexao: Conexao): Promise<void> {
    const minuto = Math.floor(dataHora.getTime() / MS_POR_MINUTO);
    await conexao.query('SELECT pg_advisory_xact_lock($1::int, $2::int)', [BLOQUEIO_DE_HORARIO, minuto]);
  },

  async contarAtivasNoHorario(
    { dataHora, id }: Pick<Reserva, 'dataHora'> & { id?: number },
    conexao: Conexao,
  ): Promise<number> {
    const { rows } = await conexao.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM reservas
       WHERE data_hora = $1 AND status <> 'cancelada' AND id IS DISTINCT FROM $2::int`,
      [dataHora, id],
    );
    return rows[0].total;
  },

  async salvar({ id, numeroPessoas, dataHora, status, observacoes }: Reserva, conexao: Conexao): Promise<void> {
    await conexao.query(
      'UPDATE reservas SET numero_pessoas = $2, data_hora = $3, status = $4, observacoes = $5 WHERE id = $1',
      [id, numeroPessoas, dataHora, status, observacoes],
    );
  },

  /** Grava no histórico. Deve rodar na mesma transação da mudança, para um não existir sem o outro. */
  async registrarEvento(
    { reservaId, statusAnterior, statusNovo, autor }: EventoReserva,
    conexao: Conexao,
  ): Promise<void> {
    await conexao.query(
      'INSERT INTO reservas_eventos (reserva_id, status_anterior, status_novo, autor) VALUES ($1, $2, $3, $4)',
      [reservaId, statusAnterior, statusNovo, autor],
    );
  },
};

export default reservaRepository;
