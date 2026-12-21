import db from '../../config/db.ts';

export const STATUS_RESERVA = ['pendente', 'confirmada', 'cancelada'] as const;
export type StatusReserva = (typeof STATUS_RESERVA)[number];

export interface ReservaResumo {
  id: number;
  numeroPessoas: number;
  dataHora: Date;
  status: StatusReserva;
  nomeCliente: string;
}

export interface NovaReserva {
  clienteId: number;
  numeroPessoas: number;
  dataHora: Date;
}

export type AlteracaoReserva = Partial<Pick<ReservaResumo, 'numeroPessoas' | 'dataHora' | 'status'>>;

/**
 * Quais reservas a consulta alcança: as de um cliente ou as de todos.
 * O filtro fica no SQL, para a conferência e a alteração serem uma única operação.
 */
export type Alcance = { clienteId: number } | 'todas';

const filtroDeCliente = (alcance: Alcance) => (alcance === 'todas' ? null : alcance.clienteId);

const reservaRepository = {
  async criar({ clienteId, numeroPessoas, dataHora }: NovaReserva): Promise<number> {
    const { rows } = await db.query<{ id: number }>(
      'INSERT INTO reservas (cliente_id, numero_pessoas, data_hora) VALUES ($1, $2, $3) RETURNING id',
      [clienteId, numeroPessoas, dataHora],
    );
    return rows[0].id;
  },

  async listar(alcance: Alcance): Promise<ReservaResumo[]> {
    const { rows } = await db.query<ReservaResumo>(
      `
      SELECT r.id, r.numero_pessoas AS "numeroPessoas", r.data_hora AS "dataHora", r.status, u.nome AS "nomeCliente"
      FROM reservas r
      JOIN clientes c ON c.id = r.cliente_id
      JOIN usuarios u ON u.id = c.usuario_id
      WHERE $1::int IS NULL OR r.cliente_id = $1
      ORDER BY r.data_hora
    `,
      [filtroDeCliente(alcance)],
    );
    return rows;
  },

  async existeAtiva(clienteId: number, dataHora: Date): Promise<boolean> {
    const { rowCount } = await db.query(
      "SELECT 1 FROM reservas WHERE cliente_id = $1 AND data_hora = $2 AND status <> 'cancelada'",
      [clienteId, dataHora],
    );
    return (rowCount ?? 0) > 0;
  },

  /** Campos ausentes mantêm o valor atual. Devolve `false` se não houver essa reserva no alcance. */
  async atualizar(
    alcance: Alcance,
    id: number,
    { numeroPessoas, dataHora, status }: AlteracaoReserva,
  ): Promise<boolean> {
    const { rowCount } = await db.query(
      `UPDATE reservas
       SET numero_pessoas = COALESCE($2, numero_pessoas),
           data_hora = COALESCE($3, data_hora),
           status = COALESCE($4, status)
       WHERE id = $1 AND ($5::int IS NULL OR cliente_id = $5)`,
      [id, numeroPessoas, dataHora, status, filtroDeCliente(alcance)],
    );
    return (rowCount ?? 0) > 0;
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
