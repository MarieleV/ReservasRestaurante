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

/** Cadastra um cliente e devolve o cabeçalho de autenticação dele. */
export async function entrarComoCliente(dados = ANA) {
  await api.post('/api/clientes').send(dados).expect(201);
  const { body } = await api.post('/api/auth/login').send({ email: dados.email, senha: dados.senha }).expect(200);
  return { userId: body.userId, auth: { Authorization: `Bearer ${body.token}` } };
}
