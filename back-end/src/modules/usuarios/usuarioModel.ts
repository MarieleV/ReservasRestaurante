import bcrypt from 'bcrypt';
import db from '../../config/db.ts';

const CUSTO_HASH = 10;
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
  telefone?: string;
  senha: string;
}

interface Credenciais {
  id: number;
  senhaHash: string;
}

const Usuario = {
  async criar({ nome, cpf, telefone, email, senha }: NovoUsuario): Promise<number> {
    const senhaHash = await bcrypt.hash(senha, CUSTO_HASH);
    const { rows } = await db.query<{ id: number }>(
      'INSERT INTO usuarios (nome, cpf, telefone, email, senha_hash) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [nome, cpf, telefone, email, senhaHash],
    );
    return rows[0].id;
  },

  async listarTodos(): Promise<Usuario[]> {
    const { rows } = await db.query<Usuario>(`SELECT ${COLUNAS_PUBLICAS} FROM usuarios ORDER BY nome`);
    return rows;
  },

  async buscarPorId(id: string): Promise<Usuario | undefined> {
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
  async atualizar(id: string, { nome, email, telefone, senha }: Partial<Omit<NovoUsuario, 'cpf'>>): Promise<boolean> {
    const senhaHash = senha ? await bcrypt.hash(senha, CUSTO_HASH) : null;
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

  async excluir(id: string): Promise<boolean> {
    const { rowCount } = await db.query('DELETE FROM usuarios WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  },
};

export default Usuario;
