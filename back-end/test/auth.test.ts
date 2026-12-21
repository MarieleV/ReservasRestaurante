import jwt from 'jsonwebtoken';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import env from '../src/config/env.ts';
import { ANA, api, db, entrarComoCliente, limparBanco } from './api.ts';

beforeEach(limparBanco);
afterAll(() => db.end());

describe('cadastro', () => {
  it('guarda a senha somente como hash', async () => {
    await api.post('/api/clientes').send(ANA).expect(201);
    const { rows } = await db.query('SELECT senha_hash FROM usuarios');
    expect(rows).toHaveLength(1);
    expect(rows[0].senha_hash).toMatch(/^\$2b\$/);
  });

  it('recusa e-mail e CPF repetidos', async () => {
    await api.post('/api/clientes').send(ANA).expect(201);
    const email = await api.post('/api/clientes').send({ ...ANA, cpf: '11144477735' });
    const cpf = await api.post('/api/clientes').send({ ...ANA, email: 'outra@email.com' });
    expect([email.status, email.body.message]).toEqual([409, 'Este e-mail já está em uso.']);
    expect([cpf.status, cpf.body.message]).toEqual([409, 'Este CPF já está em uso.']);
  });

  it('recusa cadastro incompleto', async () => {
    await api.post('/api/clientes').send({ nome: 'Ana' }).expect(400);
  });
});

describe('login', () => {
  it('responde igual para e-mail inexistente e senha errada', async () => {
    await api.post('/api/clientes').send(ANA).expect(201);
    const inexistente = await api.post('/api/auth/login').send({ email: 'x@x.com', senha: 'x' });
    const senhaErrada = await api.post('/api/auth/login').send({ email: ANA.email, senha: 'x' });
    expect(inexistente.status).toBe(401);
    expect(senhaErrada.status).toBe(401);
    expect(inexistente.body).toEqual(senhaErrada.body);
  });

  it('nunca devolve o hash da senha', async () => {
    const { auth, userId } = await entrarComoCliente();
    const { body } = await api.get(`/api/usuarios/${userId}`).set(auth).expect(200);
    expect(body).toEqual({ id: userId, nome: ANA.nome, email: ANA.email, cpf: ANA.cpf, telefone: ANA.telefone });
  });
});

describe('sessão', () => {
  it('exige token', async () => {
    await api.get('/api/reservas').expect(401);
  });

  it('recusa token assinado com outro segredo', async () => {
    const token = jwt.sign({ id: 1 }, 'outro-segredo-qualquer');
    await api.get('/api/reservas').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it('recusa token vencido', async () => {
    const token = jwt.sign({ id: 1 }, env.jwtSecret, { expiresIn: -1 });
    await api.get('/api/reservas').set('Authorization', `Bearer ${token}`).expect(401);
  });
});

describe('erros', () => {
  it('responde em JSON para rota inexistente e corpo inválido', async () => {
    const rota = await api.get('/api/nada').expect(404);
    const corpo = await api.post('/api/auth/login').type('json').send('{quebrado').expect(400);
    expect(rota.body.message).toBe('Rota não encontrada.');
    expect(corpo.body.message).toMatch('JSON válido');
  });
});
