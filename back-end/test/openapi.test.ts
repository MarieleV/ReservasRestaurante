import { compileErrors, validate } from '@readme/openapi-parser';
import type { Router } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { criarApp } from '../src/app.ts';
import logger from '../src/config/logger.ts';
import documento from '../src/docs/openapi.ts';
import {
  contaSchema,
  disponibilidadeRespostaSchema,
  erroSchema,
  idCriadoSchema,
  paginaDeClientesSchema,
  paginaDeReservasSchema,
  paginaDeUsuariosSchema,
  saudeSchema,
  usuarioSchema,
} from '../src/docs/respostas.ts';
import { ANA, api, db, entrarComoAdmin, entrarComoCliente, limparBanco } from './api.ts';

type Metodo = 'get' | 'post' | 'put' | 'delete';
type Operacao = { security?: unknown[]; responses: Record<string, { content?: unknown }> };

const operacao = (metodo: Metodo, caminho: string) =>
  (documento.paths?.[caminho] as Record<Metodo, Operacao> | undefined)?.[metodo];

/** Lê do Express as rotas registradas, no formato da especificação: `get /api/reservas/{id}`. */
function rotasDoExpress() {
  const app = criarApp(logger) as unknown as { router: Router };
  const rotas: string[] = [];
  for (const camada of app.router.stack) {
    const montagem = (camada as { rawPath?: string }).rawPath;
    if (camada.name !== 'router' || !montagem || montagem === '/api/docs') continue;
    for (const { route } of (camada.handle as unknown as Router).stack) {
      if (!route) continue;
      const caminho = (montagem + (route.path === '/' ? '' : route.path)).replace(/:(\w+)/g, '{$1}');
      for (const metodo of Object.keys((route as unknown as { methods: object }).methods)) {
        rotas.push(`${metodo} ${caminho}`);
      }
    }
  }
  return rotas.sort();
}

const rotasDocumentadas = () =>
  Object.entries(documento.paths ?? {})
    .flatMap(([caminho, item]) => Object.keys(item ?? {}).map((metodo) => `${metodo} ${caminho}`))
    .sort();

describe('especificação', () => {
  it('é um documento OpenAPI válido', async () => {
    const resultado = await validate(structuredClone(documento) as never);
    expect(resultado.valid, resultado.valid ? '' : compileErrors(resultado)).toBe(true);
  });

  it('documenta exatamente as rotas da API', () => {
    expect(rotasDocumentadas()).toEqual(rotasDoExpress());
    expect(rotasDoExpress().length).toBeGreaterThan(15);
  });

  it('toda rota tem resumo e ao menos uma resposta de sucesso', () => {
    for (const rota of rotasDocumentadas()) {
      const [metodo, caminho] = rota.split(' ') as [Metodo, string];
      const { summary, responses } = operacao(metodo, caminho) as Operacao & { summary?: string };
      expect(summary, rota).toBeTruthy();
      expect(
        Object.keys(responses).some((codigo) => codigo.startsWith('2')),
        rota,
      ).toBe(true);
    }
  });
});

describe('a documentação confere com a API', () => {
  let ana: Awaited<ReturnType<typeof entrarComoCliente>>;
  let admin: Awaited<ReturnType<typeof entrarComoAdmin>>;

  beforeAll(async () => {
    await limparBanco();
    ana = await entrarComoCliente(ANA);
    admin = await entrarComoAdmin();
  });
  afterAll(() => db.end());

  it('as rotas públicas abrem sem sessão, e as outras pedem login', async () => {
    for (const rota of rotasDocumentadas()) {
      const [metodo, caminho] = rota.split(' ') as [Metodo, string];
      const publica = operacao(metodo, caminho)?.security?.length === 0;
      const { status } = await api[metodo](caminho.replace('{id}', '1'));
      if (publica) expect(status, rota).not.toBe(401);
      else expect(status, rota).toBe(401);
    }
  });

  /** Confere se o status está documentado para a rota e se o corpo tem o formato descrito. */
  function conferir(metodo: Metodo, caminho: string, resposta: { status: number; body: unknown }, formato?: z.ZodType) {
    const documentada = operacao(metodo, caminho)?.responses[resposta.status];
    expect(documentada, `${metodo} ${caminho} não documenta a resposta ${resposta.status}`).toBeDefined();
    if (resposta.status === 204) return;
    const esperado = formato ?? erroSchema;
    const resultado = esperado.safeParse(resposta.body);
    expect(resultado.error?.issues, `${metodo} ${caminho} ${resposta.status}`).toBeUndefined();
  }

  it('as respostas de sucesso têm o formato documentado', async () => {
    const reserva = { numeroPessoas: 2, dataHora: '2099-03-04T13:00:00-03:00' };
    const criada = await api.post('/api/reservas').set(ana.auth).send(reserva);
    conferir('post', '/api/reservas', criada, idCriadoSchema);

    conferir('get', '/api/health', await api.get('/api/health'), saudeSchema);
    conferir('get', '/api/auth/me', await api.get('/api/auth/me').set(ana.auth), contaSchema);
    const login = await api.post('/api/auth/login').send({ email: ANA.email, senha: ANA.senha });
    conferir('post', '/api/auth/login', login, contaSchema);
    conferir('get', '/api/reservas', await api.get('/api/reservas').set(ana.auth), paginaDeReservasSchema);
    conferir(
      'get',
      '/api/reservas/disponibilidade',
      await api.get('/api/reservas/disponibilidade?data=2099-03-04').set(ana.auth),
      disponibilidadeRespostaSchema,
    );
    conferir('get', '/api/clientes', await api.get('/api/clientes').set(admin.auth), paginaDeClientesSchema);
    conferir('get', '/api/usuarios', await api.get('/api/usuarios').set(admin.auth), paginaDeUsuariosSchema);
    conferir('get', '/api/usuarios/{id}', await api.get(`/api/usuarios/${ana.userId}`).set(ana.auth), usuarioSchema);

    const alterar = (dados: object) => api.put(`/api/reservas/${criada.body.id}`).set(admin.auth).send(dados);
    conferir('put', '/api/reservas/{id}', await alterar({ status: 'confirmada' }));
    conferir('delete', '/api/reservas/{id}', await api.delete(`/api/reservas/${criada.body.id}`).set(ana.auth));
  });

  it('os erros têm o formato e o status documentados', async () => {
    conferir('post', '/api/clientes', await api.post('/api/clientes').send({ ...ANA, cpf: '123' }));
    conferir('post', '/api/clientes', await api.post('/api/clientes').send(ANA));
    conferir('post', '/api/auth/login', await api.post('/api/auth/login').send({ email: ANA.email, senha: 'x' }));
    conferir('get', '/api/clientes', await api.get('/api/clientes').set(ana.auth));
    conferir('get', '/api/reservas', await api.get('/api/reservas?pagina=0').set(ana.auth));
    conferir(
      'put',
      '/api/reservas/{id}',
      await api.put('/api/reservas/999').set(admin.auth).send({ status: 'cancelada' }),
    );
    conferir('delete', '/api/reservas/{id}', await api.delete('/api/reservas/abc').set(ana.auth));
    conferir(
      'post',
      '/api/reservas',
      await api.post('/api/reservas').set(admin.auth).send({ numeroPessoas: 2, dataHora: '2099-03-05T13:00:00-03:00' }),
    );
  });
});

describe('página da documentação', () => {
  it('serve a especificação em /api/docs/openapi.json', async () => {
    const { body } = await api.get('/api/docs/openapi.json').expect(200);
    expect(body).toEqual(JSON.parse(JSON.stringify(documento)));
  });

  it('serve a página interativa sem scripts embutidos, que a política de segurança bloquearia', async () => {
    const pagina = await api.get('/api/docs/').expect(200).expect('Content-Type', /html/);
    expect(pagina.get('Content-Security-Policy')).toContain("script-src 'self'");
    const scripts = [...pagina.text.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
    expect(scripts.length).toBeGreaterThan(0);
    for (const [, atributos, conteudo] of scripts) {
      expect(conteudo.trim()).toBe('');
      const [, origem] = atributos.match(/src="([^"]+)"/) ?? [];
      await api.get(`/api/docs/${origem.replace(/^\.\//, '')}`).expect(200);
    }
  });
});
