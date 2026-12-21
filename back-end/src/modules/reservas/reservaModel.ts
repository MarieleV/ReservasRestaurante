import db from '../../config/db.ts';

export type StatusReserva = 'pendente' | 'confirmada' | 'cancelada';

export interface ReservaResumo {
  id: number;
  numeroPessoas: number;
  dataHora: Date;
  status: StatusReserva;
  nomeCliente: string;
}

interface NovaReserva {
  clienteId: number;
  numeroPessoas: number;
  dataHora: Date;
}

type AlteracaoReserva = Partial<Pick<ReservaResumo, 'numeroPessoas' | 'dataHora' | 'status'>>;

const Reserva = {
  async criar({ clienteId, numeroPessoas, dataHora }: NovaReserva): Promise<number> {
    const { rows } = await db.query<{ id: number }>(
      'INSERT INTO reservas (cliente_id, numero_pessoas, data_hora) VALUES ($1, $2, $3) RETURNING id',
      [clienteId, numeroPessoas, dataHora],
    );
    return rows[0].id;
  },

  async listarTodas(): Promise<ReservaResumo[]> {
    const { rows } = await db.query<ReservaResumo>(`
      SELECT r.id, r.numero_pessoas AS "numeroPessoas", r.data_hora AS "dataHora", r.status, u.nome AS "nomeCliente"
      FROM reservas r
      JOIN clientes c ON c.id = r.cliente_id
      JOIN usuarios u ON u.id = c.usuario_id
      ORDER BY r.data_hora
    `);
    return rows;
  },

  async existeAtiva(clienteId: number, dataHora: Date): Promise<boolean> {
    const { rowCount } = await db.query(
      "SELECT 1 FROM reservas WHERE cliente_id = $1 AND data_hora = $2 AND status <> 'cancelada'",
      [clienteId, dataHora],
    );
    return (rowCount ?? 0) > 0;
  },

  /** Campos ausentes mantêm o valor atual. Devolve `false` se a reserva não existir. */
  async atualizar(id: string, { numeroPessoas, dataHora, status }: AlteracaoReserva): Promise<boolean> {
    const { rowCount } = await db.query(
      `UPDATE reservas
       SET numero_pessoas = COALESCE($2, numero_pessoas),
           data_hora = COALESCE($3, data_hora),
           status = COALESCE($4, status)
       WHERE id = $1`,
      [id, numeroPessoas, dataHora, status],
    );
    return (rowCount ?? 0) > 0;
  },

  async excluir(id: string): Promise<boolean> {
    const { rowCount } = await db.query('DELETE FROM reservas WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  },
};

export default Reserva;
