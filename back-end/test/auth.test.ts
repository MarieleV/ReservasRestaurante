import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { ANA, api, db, entrarComoCliente, limparBanco } from './api.ts';

beforeEach(limparBanco);
afterAll(() => db.end());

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

describe('erros', () => {
  it('responde em JSON para rota inexistente e corpo inválido', async () => {
    const rota = await api.get('/api/nada').expect(404);
    const corpo = await api.post('/api/auth/login').type('json').send('{quebrado').expect(400);
    expect(rota.body.message).toBe('Rota não encontrada.');
    expect(corpo.body.message).toMatch('JSON válido');
  });
});
