import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarApp } from '../src/app.ts';
import { criarLogger } from '../src/config/logger.ts';
import { ANA, db, limparBanco } from './api.ts';

let linhas: string[] = [];
const logger = criarLogger('info', { write: (linha) => void linhas.push(linha) });
const api = request(criarApp(logger));
const registros = () => linhas.map((linha) => JSON.parse(linha));

beforeEach(async () => {
  vi.restoreAllMocks();
  await limparBanco();
  linhas = [];
});
afterAll(() => db.end());

describe('logs', () => {
  it('registra a requisição com o mesmo id devolvido no cabeçalho', async () => {
    const res = await api.get('/api/nada?cpf=52998224725').expect(404);
    expect(registros()).toHaveLength(1);
    expect(registros()[0]).toMatchObject({
      level: 'warn',
      req: { id: res.headers['x-request-id'], method: 'GET', url: '/api/nada' },
      res: { statusCode: 404 },
    });
  });

  it('não registra senha, CPF nem token no cadastro e no login', async () => {
    await api.post('/api/clientes').send(ANA).expect(201);
    const { body } = await api.post('/api/auth/login').send({ email: ANA.email, senha: ANA.senha }).expect(200);
    await api.get('/api/reservas').set('Authorization', `Bearer ${body.token}`).set('Cookie', 'sessao=abc').expect(200);

    expect(linhas).toHaveLength(3);
    for (const segredo of [ANA.senha, ANA.cpf, body.token, 'sessao=abc'])
      expect(linhas.join('')).not.toContain(segredo);
  });

  it('oculta campos sensíveis passados diretamente ao logger', () => {
    logger.info({ senha: 'x1', usuario: { cpf: 'x2' }, req: { headers: { authorization: 'x3', 'set-cookie': 'x4' } } });
    expect(linhas.join('')).not.toMatch(/x[1-4]/);
  });

  it('registra o erro inesperado uma vez, sem os dados da linha, e responde sem detalhes', async () => {
    const falha = Object.assign(new Error('falha no banco'), { detail: `Failing row contains (${ANA.cpf})` });
    vi.spyOn(db, 'query').mockRejectedValueOnce(falha);

    const { body } = await api.post('/api/auth/login').send({ email: ANA.email, senha: ANA.senha }).expect(500);
    expect(body).toEqual({ message: 'Erro interno. Tente novamente mais tarde.' });
    expect(registros()).toHaveLength(1);
    expect(registros()[0]).toMatchObject({ level: 'error', err: { message: 'falha no banco' } });
    expect(linhas[0]).not.toContain(ANA.cpf);
  });
});

describe('saúde', () => {
  it('responde 200 com o banco disponível e não gera log', async () => {
    const { body } = await api.get('/api/health').expect(200);
    expect(body).toEqual({ status: 'ok' });
    expect(linhas).toHaveLength(0);
  });

  it('responde 503 com o banco indisponível e registra a falha', async () => {
    vi.spyOn(db, 'query').mockRejectedValueOnce(new Error('sem conexão'));
    const { body } = await api.get('/api/health').expect(503);
    expect(body).toEqual({ status: 'indisponivel' });
    expect(registros()).toMatchObject([{ level: 'error', msg: 'Banco de dados indisponível' }]);
  });
});
