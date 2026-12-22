import db from '../../config/db.ts';
import type { Conexao } from '../../config/transacao.ts';
import { limiteEDeslocamento, type Pagina, type Paginacao } from '../../validation/paginacao.ts';

const COLUNAS_PUBLICAS = 'id, nome, email, cpf, telefone';

export interface Usuario {
  id: number;
  nome: string;
  email: string;
  cpf: string;
  telefone: string | null;
}

export interface NovoUsuario {
  nome: string;
  cpf: string;
  email: string;
  telefone?: string | null;
  senhaHash: string;
}

interface Credenciais {
  id: number;
  senhaHash: string;
}

const usuarioRepository = {
  async criar({ nome, cpf, telefone, email, senhaHash }: NovoUsuario, conexao: Conexao): Promise<number> {
    const { rows } = await conexao.query<{ id: number }>(
      'INSERT INTO usuarios (nome, cpf, telefone, email, senha_hash) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [nome, cpf, telefone, email, senhaHash],
    );
    return rows[0].id;
  },

  /** Em ordem de nome; o id desempata entre homônimos. */
  async listar(paginacao: Paginacao): Promise<Pagina<Usuario>> {
    const [itens, contagem] = await Promise.all([
      db.query<Usuario>(
        `SELECT ${COLUNAS_PUBLICAS} FROM usuarios ORDER BY nome, id LIMIT $1 OFFSET $2`,
        limiteEDeslocamento(paginacao),
      ),
      db.query<{ total: number }>('SELECT count(*)::int AS total FROM usuarios'),
    ]);
    return { itens: itens.rows, total: contagem.rows[0].total, ...paginacao };
  },

  async buscarPorId(id: number): Promise<Usuario | undefined> {
    const { rows } = await db.query<Usuario>(`SELECT ${COLUNAS_PUBLICAS} FROM usuarios WHERE id = $1`, [id]);
    return rows[0];
  },

  /** Único acesso ao hash da senha, usado no login. */
  async buscarCredenciais(email: string): Promise<Credenciais | undefined> {
    const { rows } = await db.query<Credenciais>(
      'SELECT id, senha_hash AS "senhaHash" FROM usuarios WHERE email = $1',
      [email],
    );
    return rows[0];
  },

  /** Campos ausentes mantêm o valor atual. Devolve `false` se o usuário não existir. */
  async atualizar(
    id: number,
    { nome, email, telefone, senhaHash }: Partial<Omit<NovoUsuario, 'cpf'>>,
  ): Promise<boolean> {
    const { rowCount } = await db.query(
      `UPDATE usuarios
       SET nome = COALESCE($2, nome),
           email = COALESCE($3, email),
           telefone = COALESCE($4, telefone),
           senha_hash = COALESCE($5, senha_hash)
       WHERE id = $1`,
      [id, nome, email, telefone, senhaHash],
    );
    return (rowCount ?? 0) > 0;
  },

  async excluir(id: number): Promise<boolean> {
    const { rowCount } = await db.query('DELETE FROM usuarios WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  },
};

export default usuarioRepository;
