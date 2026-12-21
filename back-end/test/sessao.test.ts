import jwt from 'jsonwebtoken';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import env from '../src/config/env.ts';
import { MAXIMO_DE_FALHAS } from '../src/middlewares/limiteLoginMiddleware.ts';
import { ANA, api, db, entrarComoAdmin, entrarComoCliente, limparBanco } from './api.ts';

let ana: Awaited<ReturnType<typeof entrarComoCliente>>;

const login = (senha = ANA.senha) => api.post('/api/auth/login').send({ email: ANA.email, senha });
const comToken = (token: string) => api.get('/api/auth/me').set('Cookie', `sessao=${token}`);

beforeEach(async () => {
  await limparBanco();
  ana = await entrarComoCliente();
});
afterAll(() => db.end());

describe('login', () => {
  it('grava o token somente em cookie protegido', async () => {
    const res = await login().expect(200);
    const [cookie] = res.get('Set-Cookie') ?? [];
    for (const atributo of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api', 'Max-Age=3600']) {
      expect(cookie).toContain(atributo);
    }
    expect(res.body).toEqual({ id: ana.userId, nome: ANA.nome, email: ANA.email, papel: 'cliente' });
  });

  it('não abre sessão com senha errada', async () => {
    const res = await login('errada').expect(401);
    expect(res.get('Set-Cookie')).toBeUndefined();
  });
});

describe('sessão', () => {
  it('informa quem está conectado', async () => {
    const admin = await entrarComoAdmin();
    expect((await api.get('/api/auth/me').set(ana.auth).expect(200)).body).toMatchObject({ papel: 'cliente' });
    expect((await api.get('/api/auth/me').set(admin.auth).expect(200)).body).toMatchObject({ papel: 'admin' });
  });

  it('exige o cookie e ignora o cabeçalho Authorization', async () => {
    const token = ana.auth.Cookie.split('=')[1];
    await comToken(token).expect(200);
    await api.get('/api/auth/me').expect(401);
    await api.get('/api/auth/me').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it('recusa sessão vencida, adulterada ou assinada com outro segredo', async () => {
    const dados = { id: ana.userId };
    await comToken(jwt.sign(dados, env.jwtSecret)).expect(200);
    await comToken(jwt.sign(dados, env.jwtSecret, { expiresIn: -1 })).expect(401);
    await comToken(jwt.sign(dados, 'outro-segredo-qualquer')).expect(401);
    await comToken(jwt.sign(dados, null, { algorithm: 'none' })).expect(401);
    await comToken('qualquer-coisa').expect(401);
  });

  it('sair apaga o cookie, mesmo sem sessão', async () => {
    const res = await api.post('/api/auth/logout').set(ana.auth).expect(204);
    expect(res.get('Set-Cookie')?.[0]).toMatch(/^sessao=;.*Path=\/api;.*Expires=Thu, 01 Jan 1970/);
    await api.post('/api/auth/logout').expect(204);
  });
});

it('envia os cabeçalhos de segurança', async () => {
  const { headers } = await api.get('/api/health').expect(200);
  expect(headers).toMatchObject({ 'x-content-type-options': 'nosniff' });
  expect(headers).toHaveProperty('content-security-policy');
  expect(headers).not.toHaveProperty('x-powered-by');
});

// Por último: depois dele, o IP dos testes fica bloqueado neste arquivo.
it('bloqueia depois de muitas senhas erradas, mas não por entrar várias vezes', async () => {
  for (let i = 0; i <= MAXIMO_DE_FALHAS; i++) await login().expect(200);

  let falhas = 0;
  while ((await login('errada')).status === 401) falhas++;
  // Um teste acima já errou a senha uma vez.
  expect(falhas).toBe(MAXIMO_DE_FALHAS - 1);

  const res = await login().expect(429);
  expect(res.body.message).toMatch('Muitas tentativas');
  expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
});
