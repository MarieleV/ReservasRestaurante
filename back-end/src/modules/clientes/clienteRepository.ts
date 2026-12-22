import db from '../../config/db.ts';
import type { Conexao } from '../../config/transacao.ts';
import { limiteEDeslocamento, type Pagina, type Paginacao } from '../../validation/paginacao.ts';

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
  async criar(usuarioId: number, conexao: Conexao): Promise<number> {
    const { rows } = await conexao.query<{ id: number }>('INSERT INTO clientes (usuario_id) VALUES ($1) RETURNING id', [
      usuarioId,
    ]);
    return rows[0].id;
  },

  /** Em ordem de nome; o id desempata entre homônimos. As reservas só são contadas para a página pedida. */
  async listar(paginacao: Paginacao): Promise<Pagina<ClienteResumo>> {
    const [itens, contagem] = await Promise.all([
      db.query<ClienteResumo>(
        `SELECT p.id, p.nome, p.email, p.cpf, p.telefone, p.criado_em AS "criadoEm",
                (SELECT count(*)::int FROM reservas r WHERE r.cliente_id = p.id AND r.status <> 'cancelada')
                  AS "reservasAtivas"
         FROM (
           SELECT c.id, u.nome, u.email, u.cpf, u.telefone, c.criado_em
           FROM clientes c
           JOIN usuarios u ON u.id = c.usuario_id
           ORDER BY u.nome, c.id
           LIMIT $1 OFFSET $2
         ) AS p
         ORDER BY p.nome, p.id`,
        limiteEDeslocamento(paginacao),
      ),
      db.query<{ total: number }>('SELECT count(*)::int AS total FROM clientes'),
    ]);
    return { itens: itens.rows, total: contagem.rows[0].total, ...paginacao };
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
