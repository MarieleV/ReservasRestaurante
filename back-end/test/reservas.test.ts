import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { api, db, entrarComoCliente, limparBanco } from './api.ts';

let auth: { Authorization: string };

beforeEach(async () => {
  await limparBanco();
  ({ auth } = await entrarComoCliente());
});
afterAll(() => db.end());

/** Uma quarta-feira do ano que vem, para o teste não vencer com o tempo. */
function quartaFeira(hora: string) {
  const data = new Date(Date.UTC(new Date().getUTCFullYear() + 1, 2, 1, 12));
  while (data.getUTCDay() !== 3) data.setUTCDate(data.getUTCDate() + 1);
  return `${data.toISOString().slice(0, 10)}T${hora}:00-03:00`;
}

const reservar = (dados: Record<string, unknown> = {}) =>
  api
    .post('/api/reservas')
    .set(auth)
    .send({ numeroPessoas: 4, dataHora: quartaFeira('13:00'), ...dados });

describe('criar reserva', () => {
  it('começa pendente e aparece na lista', async () => {
    const { body } = await reservar().expect(201);
    const lista = await api.get('/api/reservas').set(auth).expect(200);
    expect(lista.body).toEqual([
      {
        id: body.id,
        numeroPessoas: 4,
        dataHora: new Date(quartaFeira('13:00')).toISOString(),
        status: 'pendente',
        nomeCliente: 'Ana Lima',
      },
    ]);
  });

  it.each([
    ['data passada', { dataHora: '2020-01-01T13:00:00-03:00' }],
    ['horário fechado', { dataHora: quartaFeira('08:00') }],
    ['data inválida', { dataHora: 'ontem' }],
    ['zero pessoas', { numeroPessoas: 0 }],
    ['número de pessoas em texto', { numeroPessoas: 'dois' }],
  ])('recusa %s', async (_, dados) => {
    await reservar(dados).expect(400);
  });

  it('recusa reserva repetida, mas aceita depois de cancelar', async () => {
    const { body } = await reservar().expect(201);
    await reservar().expect(409);
    await api.put(`/api/reservas/${body.id}`).set(auth).send({ status: 'cancelada' }).expect(204);
    await reservar().expect(201);
  });
});

describe('atualizar e excluir', () => {
  it('altera somente os campos enviados', async () => {
    const { body } = await reservar().expect(201);
    await api.put(`/api/reservas/${body.id}`).set(auth).send({ numeroPessoas: 6 }).expect(204);
    const lista = await api.get('/api/reservas').set(auth);
    expect(lista.body[0]).toMatchObject({ numeroPessoas: 6, status: 'pendente' });
  });

  it('recusa status desconhecido e corpo vazio', async () => {
    const { body } = await reservar().expect(201);
    await api.put(`/api/reservas/${body.id}`).set(auth).send({ status: 'talvez' }).expect(400);
    await api.put(`/api/reservas/${body.id}`).set(auth).send({}).expect(400);
  });

  it('responde 404 para reserva inexistente e 400 para id inválido', async () => {
    await api.delete('/api/reservas/999').set(auth).expect(404);
    await api.delete('/api/reservas/abc').set(auth).expect(400);
  });
});

it('excluir o cliente remove também o usuário e as reservas', async () => {
  await reservar().expect(201);
  const { body } = await api.get('/api/clientes').set(auth).expect(200);
  await api.delete(`/api/clientes/${body[0].id}`).set(auth).expect(204);

  const { rows } = await db.query(
    'SELECT (SELECT count(*)::int FROM usuarios) AS usuarios, (SELECT count(*)::int FROM reservas) AS reservas',
  );
  expect(rows[0]).toEqual({ usuarios: 0, reservas: 0 });
});
