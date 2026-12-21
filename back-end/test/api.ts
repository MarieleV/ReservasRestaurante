import bcrypt from 'bcrypt';
import request from 'supertest';
import { criarApp } from '../src/app.ts';
import db from '../src/config/db.ts';
import logger from '../src/config/logger.ts';

export const api = request(criarApp(logger));
export { db };

export const limparBanco = () => db.query('TRUNCATE usuarios RESTART IDENTITY CASCADE');

export const ANA = {
  nome: 'Ana Lima',
  email: 'ana@email.com',
  telefone: '11990012345',
  cpf: '52998224725',
  senha: 'segredo123',
};

export const BRUNO = { ...ANA, nome: 'Bruno Mendes', email: 'bruno@email.com', cpf: '11144477735' };

async function entrar(email: string, senha: string) {
  const res = await api.post('/api/auth/login').send({ email, senha }).expect(200);
  const [cookie] = res.get('Set-Cookie') ?? [];
  return { userId: res.body.id as number, auth: { Cookie: cookie.split(';')[0] } };
}

/** Não existe cadastro de admin pela API, então ele é criado direto no banco. */
export async function entrarComoAdmin() {
  const { rows } = await db.query(
    "INSERT INTO usuarios (nome, cpf, email, senha_hash) VALUES ('Admin', '39053344705', 'admin@email.com', $1) RETURNING id",
    [await bcrypt.hash('senha-admin', 4)],
  );
  await db.query("INSERT INTO administradores (usuario_id, cargo) VALUES ($1, 'Gerente')", [rows[0].id]);
  return entrar('admin@email.com', 'senha-admin');
}

/** Cadastra um cliente e devolve o id dele e o cabeçalho com a sessão. */
export async function entrarComoCliente(dados = ANA) {
  const { body } = await api.post('/api/clientes').send(dados).expect(201);
  return { clienteId: body.id as number, ...(await entrar(dados.email, dados.senha)) };
}
