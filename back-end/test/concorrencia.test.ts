import jwt from 'jsonwebtoken';
import { afterAll, beforeEach, expect, it } from 'vitest';
import env from '../src/config/env.ts';
import { CAPACIDADE_POR_HORARIO } from '../src/modules/reservas/reservaRegras.ts';
import { api, db, limparBanco } from './api.ts';

const QUARTA_13H = '2099-03-04T13:00:00-03:00';
const QUARTA_20H = '2099-03-04T20:00:00-03:00';

/** Cria os clientes direto no banco: pela API, o cálculo de tantas senhas deixaria o teste lento. */
async function criarClientes(quantidade: number) {
  const { rows } = await db.query<{ usuarioId: number }>(
    `WITH novos AS (
       INSERT INTO usuarios (nome, cpf, email, senha_hash)
       SELECT 'Cliente ' || n, lpad(n::text, 11, '0'), 'cliente' || n || '@email.com', 'sem-login'
       FROM generate_series(1, $1) AS n
       RETURNING id
     )
     INSERT INTO clientes (usuario_id) SELECT id FROM novos RETURNING usuario_id AS "usuarioId"`,
    [quantidade],
  );
  return rows.map(({ usuarioId }) => `sessao=${jwt.sign({ id: usuarioId }, env.jwtSecret)}`);
}

const reservar = (sessao: string, dataHora: string) =>
  api.post('/api/reservas').set('Cookie', sessao).send({ numeroPessoas: 2, dataHora });
const alterar = (sessao: string, id: number, dados: object) =>
  api.put(`/api/reservas/${id}`).set('Cookie', sessao).send(dados);

const contar = (respostas: { status: number }[], status: number) => respostas.filter((r) => r.status === status).length;

async function ativasNoHorario(dataHora: string) {
  const { rows } = await db.query<{ total: number }>(
    "SELECT count(*)::int AS total FROM reservas WHERE data_hora = $1 AND status <> 'cancelada'",
    [dataHora],
  );
  return rows[0].total;
}

beforeEach(limparBanco);
afterAll(() => db.end());

it('aceita exatamente 15 de 30 pedidos simultâneos para o mesmo horário', async () => {
  const sessoes = await criarClientes(30);
  const respostas = await Promise.all(sessoes.map((sessao) => reservar(sessao, QUARTA_13H)));

  expect(contar(respostas, 201)).toBe(CAPACIDADE_POR_HORARIO);
  expect(contar(respostas, 409)).toBe(30 - CAPACIDADE_POR_HORARIO);
  expect(respostas.find((r) => r.status === 409)?.body).toMatchObject({
    message: expect.stringMatching('lotado'),
    campos: [{ campo: 'dataHora' }],
  });
  expect(await ativasNoHorario(QUARTA_13H)).toBe(CAPACIDADE_POR_HORARIO);
});

it('não ultrapassa a capacidade quando reservas são movidas ao mesmo tempo', async () => {
  const sessoes = await criarClientes(25);
  const [fixas, moveis] = [sessoes.slice(0, 10), sessoes.slice(10)];
  await Promise.all(fixas.map((sessao) => reservar(sessao, QUARTA_13H).expect(201)));
  const outras = await Promise.all(moveis.map((sessao) => reservar(sessao, QUARTA_20H).expect(201)));

  const respostas = await Promise.all(
    moveis.map((sessao, i) => alterar(sessao, outras[i].body.id, { dataHora: QUARTA_13H })),
  );
  expect(contar(respostas, 204)).toBe(5);
  expect(contar(respostas, 409)).toBe(10);
  expect(await ativasNoHorario(QUARTA_13H)).toBe(CAPACIDADE_POR_HORARIO);
  // Quem não conseguiu mudar continua com a reserva original.
  expect(await ativasNoHorario(QUARTA_20H)).toBe(10);
});

it('aceita um só pedido do mesmo cliente para o dia, mesmo em horários diferentes', async () => {
  const [sessao] = await criarClientes(1);
  const horarios = ['12:00', '12:30', '13:00', '13:30', '19:00', '20:00', '21:00', '22:00'];
  const respostas = await Promise.all(horarios.map((hora) => reservar(sessao, `2099-03-04T${hora}:00-03:00`)));

  expect(contar(respostas, 201)).toBe(1);
  expect(contar(respostas, 409)).toBe(horarios.length - 1);
  expect(respostas.find((r) => r.status === 409)?.body).toMatchObject({
    message: expect.stringMatching('neste dia'),
    campos: [{ campo: 'dataHora' }],
  });
});

it('libera a vaga ao cancelar e não impede editar uma reserva do horário lotado', async () => {
  const sessoes = await criarClientes(16);
  const cheias = await Promise.all(sessoes.slice(0, 15).map((sessao) => reservar(sessao, QUARTA_13H).expect(201)));
  await reservar(sessoes[15], QUARTA_13H).expect(409);

  await alterar(sessoes[0], cheias[0].body.id, { numeroPessoas: 8 }).expect(204);
  await alterar(sessoes[0], cheias[0].body.id, { status: 'cancelada' }).expect(204);
  await reservar(sessoes[15], QUARTA_13H).expect(201);
});

it('troca de horários cruzada não trava', async () => {
  const [ana, bruno] = await criarClientes(2);
  const a = await reservar(ana, QUARTA_13H).expect(201);
  const b = await reservar(bruno, QUARTA_20H).expect(201);
  for (let i = 0; i < 10; i++) {
    const [paraAna, paraBruno] = i % 2 === 0 ? [QUARTA_20H, QUARTA_13H] : [QUARTA_13H, QUARTA_20H];
    const respostas = await Promise.all([
      alterar(ana, a.body.id, { dataHora: paraAna }),
      alterar(bruno, b.body.id, { dataHora: paraBruno }),
    ]);
    expect(contar(respostas, 204)).toBe(2);
  }
});
