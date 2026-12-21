import db from '../../config/db.ts';

export interface ClienteResumo {
  id: number;
  nome: string;
  email: string;
  cpf: string;
  telefone: string | null;
  criadoEm: Date;
  reservasAtivas: number;
}

const clienteRepository = {
  async criar(usuarioId: number): Promise<number> {
    const { rows } = await db.query<{ id: number }>('INSERT INTO clientes (usuario_id) VALUES ($1) RETURNING id', [
      usuarioId,
    ]);
    return rows[0].id;
  },

  async buscarPorUsuario(usuarioId: number): Promise<{ id: number } | undefined> {
    const { rows } = await db.query<{ id: number }>('SELECT id FROM clientes WHERE usuario_id = $1', [usuarioId]);
    return rows[0];
  },

  async listarTodos(): Promise<ClienteResumo[]> {
    const { rows } = await db.query<ClienteResumo>(`
      SELECT c.id, u.nome, u.email, u.cpf, u.telefone, c.criado_em AS "criadoEm",
             COUNT(r.id) FILTER (WHERE r.status <> 'cancelada')::int AS "reservasAtivas"
      FROM clientes c
      JOIN usuarios u ON u.id = c.usuario_id
      LEFT JOIN reservas r ON r.cliente_id = c.id
      GROUP BY c.id, u.id
      ORDER BY u.nome
    `);
    return rows;
  },

  /** Exclui o usuário dono do cadastro; o cliente e as reservas saem em cascata. */
  async excluir(id: number): Promise<boolean> {
    const { rowCount } = await db.query(
      'DELETE FROM usuarios WHERE id = (SELECT usuario_id FROM clientes WHERE id = $1)',
      [id],
    );
    return (rowCount ?? 0) > 0;
  },
};

export default clienteRepository;
