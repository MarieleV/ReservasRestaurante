const bcrypt = require('bcrypt');
const db = require('../../config/db');

const CUSTO_HASH = 10;
const COLUNAS_PUBLICAS = 'id, nome, email, cpf, telefone';

const Usuario = {
  async criar({ nome, cpf, telefone, email, senha }) {
    const senhaHash = await bcrypt.hash(senha, CUSTO_HASH);
    const { rows } = await db.query(
      'INSERT INTO usuarios (nome, cpf, telefone, email, senha_hash) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [nome, cpf, telefone, email, senhaHash],
    );
    return rows[0].id;
  },

  async listarTodos() {
    const { rows } = await db.query(`SELECT ${COLUNAS_PUBLICAS} FROM usuarios ORDER BY nome`);
    return rows;
  },

  async buscarPorId(id) {
    const { rows } = await db.query(`SELECT ${COLUNAS_PUBLICAS} FROM usuarios WHERE id = $1`, [id]);
    return rows[0];
  },

  /** Único acesso ao hash da senha, usado no login. */
  async buscarCredenciais(email) {
    const { rows } = await db.query('SELECT id, senha_hash AS "senhaHash" FROM usuarios WHERE email = $1', [email]);
    return rows[0];
  },

  /** Campos ausentes mantêm o valor atual. Devolve `false` se o usuário não existir. */
  async atualizar(id, { nome, email, telefone, senha }) {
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
    return rowCount > 0;
  },

  async excluir(id) {
    const { rowCount } = await db.query('DELETE FROM usuarios WHERE id = $1', [id]);
    return rowCount > 0;
  },
};

module.exports = Usuario;
