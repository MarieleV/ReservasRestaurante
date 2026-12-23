import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { CAPACIDADE_POR_HORARIO, HORARIOS } from '../src/modules/reservas/reservaRegras.ts';
import * as reservaService from '../src/modules/reservas/reservaService.ts';
import { ANA, BRUNO, api, db, entrarComoAdmin, entrarComoCliente, limparBanco } from './api.ts';

const QUARTA = '2099-03-04';
const SABADO = '2099-03-07';

let ana: Awaited<ReturnType<typeof entrarComoCliente>>;
let bruno: typeof ana;
let admin: Awaited<ReturnType<typeof entrarComoAdmin>>;

beforeEach(async () => {
  await limparBanco();
  ana = await entrarComoCliente(ANA);
  bruno = await entrarComoCliente(BRUNO);
  admin = await entrarComoAdmin();
});
afterAll(() => db.end());

/** Grava direto no banco, sem as regras da API, para montar cenários grandes rapidamente. */
async function inserir(clienteId: number, dataHora: string, status = 'pendente') {
  const { rows } = await db.query<{ id: number }>(
    'INSERT INTO reservas (cliente_id, numero_pessoas, data_hora, status) VALUES ($1, 2, $2, $3) RETURNING id',
    [clienteId, dataHora, status],
  );
  return rows[0].id;
}

/** Uma reserva por dia, a partir de 01/03/2099, às 13:00. */
async function inserirEmDiasSeguidos(clienteId: number, quantidade: number) {
  const ids = [];
  for (let dia = 1; dia <= quantidade; dia++) {
    ids.push(await inserir(clienteId, `2099-03-${String(dia).padStart(2, '0')}T13:00:00-03:00`));
  }
  return ids;
}

/** Clientes sem senha de verdade, direto no banco: pela API, o cálculo das senhas deixaria o teste lento. */
async function criarClientes(quantidade: number) {
  const { rows } = await db.query<{ id: number }>(
    `WITH novos AS (
       INSERT INTO usuarios (nome, cpf, email, senha_hash)
       SELECT 'Cliente ' || n, lpad(n::text, 11, '0'), 'cliente' || n || '@email.com', 'sem-login'
       FROM generate_series(1, $1) AS n
       RETURNING id
     )
     INSERT INTO clientes (usuario_id) SELECT id FROM novos RETURNING id`,
    [quantidade],
  );
  return rows.map(({ id }) => id);
}

const listar = (auth: { Cookie: string }, consulta: Record<string, string | number> = {}) =>
  api.get('/api/reservas').query(consulta).set(auth);

describe('lista de reservas', () => {
  it('devolve 20 por padrão, com o total', async () => {
    await inserirEmDiasSeguidos(ana.clienteId, 25);
    const { body } = await listar(ana.auth).expect(200);
    expect(body).toMatchObject({ pagina: 1, porPagina: 20, total: 25 });
    expect(body.itens).toHaveLength(20);
  });

  it('percorre as páginas sem repetir nem pular reservas', async () => {
    const ids = await inserirEmDiasSeguidos(ana.clienteId, 25);
    const vistas = [];
    for (let pagina = 1; pagina <= 3; pagina++) {
      const { body } = await listar(admin.auth, { pagina, porPagina: 10 }).expect(200);
      vistas.push(...body.itens.map((r: { id: number }) => r.id));
    }
    expect(vistas).toEqual(ids);
    expect((await listar(admin.auth, { pagina: 4, porPagina: 10 }).expect(200)).body).toMatchObject({
      itens: [],
      total: 25,
    });
  });

  it('desempata reservas do mesmo horário pelo id', async () => {
    // Canceladas, porque um cliente só pode ter uma reserva ativa por dia.
    const ids = [];
    for (let i = 0; i < 5; i++) ids.push(await inserir(ana.clienteId, `${QUARTA}T13:00-03`, 'cancelada'));
    const primeira = (await listar(admin.auth, { porPagina: 3 })).body.itens;
    const segunda = (await listar(admin.auth, { porPagina: 3, pagina: 2 })).body.itens;
    expect([...primeira, ...segunda].map((r: { id: number }) => r.id)).toEqual(ids);
  });

  it('filtra pelo dia do restaurante, não pelo dia em UTC', async () => {
    // 22:00 em São Paulo já é o dia seguinte em UTC.
    const ultimaDaQuarta = await inserir(ana.clienteId, `${QUARTA}T22:00:00-03:00`);
    await inserir(ana.clienteId, '2099-03-03T22:00:00-03:00');
    await inserir(ana.clienteId, '2099-03-05T12:00:00-03:00');
    const { body } = await listar(ana.auth, { data: QUARTA }).expect(200);
    expect(body).toMatchObject({ total: 1, itens: [{ id: ultimaDaQuarta }] });
  });

  it('filtra por status e combina os filtros', async () => {
    await inserir(ana.clienteId, `${QUARTA}T13:00-03`, 'cancelada');
    const confirmada = await inserir(ana.clienteId, `${QUARTA}T19:00-03`, 'confirmada');
    await inserir(ana.clienteId, '2099-03-05T19:00-03', 'confirmada');
    const { body } = await listar(ana.auth, { data: QUARTA, status: 'confirmada' }).expect(200);
    expect(body).toMatchObject({ total: 1, itens: [{ id: confirmada }] });
  });

  it('busca pelo nome ou e-mail de quem reservou, sem diferenciar maiúsculas', async () => {
    const daAna = await inserirEmDiasSeguidos(ana.clienteId, 2);
    const doBruno = await inserirEmDiasSeguidos(bruno.clienteId, 1);
    expect((await listar(admin.auth, { busca: 'LIMA' }).expect(200)).body).toMatchObject({
      total: 2,
      itens: daAna.map((id) => ({ id, nomeCliente: ANA.nome })),
    });
    expect((await listar(admin.auth, { busca: 'bruno@' }).expect(200)).body).toMatchObject({
      total: 1,
      itens: [{ id: doBruno[0] }],
    });
    expect((await listar(admin.auth, { busca: '   ' }).expect(200)).body.total).toBe(3);
  });

  it('na busca, % e _ valem como texto', async () => {
    await inserirEmDiasSeguidos(ana.clienteId, 1);
    expect((await listar(admin.auth, { busca: '%' }).expect(200)).body.total).toBe(0);
    expect((await listar(admin.auth, { busca: 'ana_' }).expect(200)).body.total).toBe(0);
  });

  it('o cliente busca só entre as próprias reservas', async () => {
    await inserirEmDiasSeguidos(bruno.clienteId, 1);
    expect((await listar(ana.auth, { busca: 'Bruno' }).expect(200)).body.total).toBe(0);
  });

  it('o cliente continua vendo só as próprias reservas, também no total', async () => {
    await inserirEmDiasSeguidos(ana.clienteId, 3);
    await inserirEmDiasSeguidos(bruno.clienteId, 2);
    expect((await listar(bruno.auth)).body.total).toBe(2);
    expect((await listar(admin.auth)).body.total).toBe(5);
  });

  it.each([
    ['página zero', { pagina: 0 }],
    ['página em texto', { pagina: 'dois' }],
    ['página fracionada', { pagina: 1.5 }],
    ['mais de 100 por página', { porPagina: 101 }],
    ['data em outro formato', { data: '04/03/2099' }],
    ['data inexistente', { data: '2099-02-30' }],
    ['status desconhecido', { status: 'talvez' }],
    ['busca longa demais', { busca: 'a'.repeat(101) }],
  ])('recusa %s com 400', async (_, consulta) => {
    const { body } = await listar(ana.auth, consulta).expect(400);
    expect(body.campos).toHaveLength(1);
  });
});

describe('listas do administrador', () => {
  it.each([
    ['/api/clientes', 2],
    ['/api/usuarios', 3],
  ])('%s é paginada', async (rota, total) => {
    const { body } = await api.get(rota).query({ porPagina: 1, pagina: 2 }).set(admin.auth).expect(200);
    expect(body).toMatchObject({ pagina: 2, porPagina: 1, total });
    expect(body.itens).toHaveLength(1);
  });

  it.each([
    ['o nome', 'mendes', [BRUNO.nome]],
    ['o e-mail', 'ANA@EMAIL', [ANA.nome]],
    ['o CPF, com ou sem pontuação', BRUNO.cpf.replace(/^(\d{3})(\d{3})/, '$1.$2.'), [BRUNO.nome]],
    ['um texto que ninguém tem', 'zzz', []],
  ])('busca clientes pelo %s', async (_, busca, nomes) => {
    const { body } = await api.get('/api/clientes').query({ busca }).set(admin.auth).expect(200);
    expect(body.itens.map((c: { nome: string }) => c.nome)).toEqual(nomes);
    expect(body.total).toBe(nomes.length);
  });

  it('conta as reservas ativas de cada cliente', async () => {
    await inserir(ana.clienteId, `${QUARTA}T13:00-03`);
    await inserir(ana.clienteId, '2099-03-05T13:00-03', 'cancelada');
    const { body } = await api.get('/api/clientes').set(admin.auth).expect(200);
    expect(body.itens).toMatchObject([
      { nome: ANA.nome, reservasAtivas: 1 },
      { nome: BRUNO.nome, reservasAtivas: 0 },
    ]);
  });
});

describe('disponibilidade', () => {
  const consultar = (data: string) =>
    api.get('/api/reservas/disponibilidade').query({ data }).set(ana.auth).expect(200);

  it('mostra todos os horários de um dia útil, com as vagas', async () => {
    const { body } = await consultar(QUARTA);
    expect(body.data).toBe(QUARTA);
    expect(body.horarios.map((h: { horario: string }) => h.horario)).toEqual(HORARIOS);
    expect(body.horarios.every((h: { vagas: number }) => h.vagas === CAPACIDADE_POR_HORARIO)).toBe(true);
    // O último horário já é o dia seguinte em UTC.
    expect(body.horarios.at(-1)).toEqual({ horario: '22:00', dataHora: '2099-03-05T01:00:00.000Z', vagas: 15 });
  });

  it('desconta as reservas ativas, mas não as canceladas', async () => {
    await inserir(ana.clienteId, `${QUARTA}T13:00-03`);
    await inserir(bruno.clienteId, `${QUARTA}T13:00-03`, 'confirmada');
    await inserir(bruno.clienteId, `${QUARTA}T13:00-03`, 'cancelada');
    await inserir(ana.clienteId, `${QUARTA}T13:30-03`, 'cancelada');
    const { body } = await consultar(QUARTA);
    const vagas = Object.fromEntries(
      body.horarios.map((h: { horario: string; vagas: number }) => [h.horario, h.vagas]),
    );
    expect(vagas).toMatchObject({ '12:30': 15, '13:00': 13, '13:30': 15 });
  });

  it('mostra o horário lotado com zero vagas', async () => {
    for (const clienteId of await criarClientes(CAPACIDADE_POR_HORARIO)) await inserir(clienteId, `${QUARTA}T19:00-03`);
    const { body } = await consultar(QUARTA);
    expect(body.horarios.find((h: { horario: string }) => h.horario === '19:00').vagas).toBe(0);
  });

  it('não mostra horários no fim de semana nem em dias que já passaram', async () => {
    expect((await consultar(SABADO)).body.horarios).toEqual([]);
    expect((await consultar('2020-03-04')).body.horarios).toEqual([]);
  });

  it('no dia de hoje, mostra só os horários que ainda não começaram', async () => {
    const agora = new Date(`${QUARTA}T13:10:00-03:00`);
    const { horarios } = await reservaService.disponibilidade(QUARTA, agora);
    expect(horarios[0].horario).toBe('13:30');
    // 12:00, 12:30 e 13:00 já passaram.
    expect(horarios).toHaveLength(HORARIOS.length - 3);
  });

  it('exige uma data válida e uma sessão', async () => {
    await api.get('/api/reservas/disponibilidade').set(ana.auth).expect(400);
    await api.get('/api/reservas/disponibilidade').query({ data: 'amanhã' }).set(ana.auth).expect(400);
    await api.get('/api/reservas/disponibilidade').query({ data: QUARTA }).expect(401);
  });
});
