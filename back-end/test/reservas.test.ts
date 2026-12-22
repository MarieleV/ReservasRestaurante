import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { api, db, entrarComoCliente, limparBanco } from './api.ts';

let auth: { Cookie: string };
let clienteId: number;

beforeEach(async () => {
  await limparBanco();
  ({ auth, clienteId } = await entrarComoCliente());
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
    expect(lista.body.itens).toEqual([
      {
        id: body.id,
        numeroPessoas: 4,
        dataHora: new Date(quartaFeira('13:00')).toISOString(),
        status: 'pendente',
        observacoes: null,
        nomeCliente: 'Ana Lima',
      },
    ]);
  });

  it.each([
    ['data passada', { dataHora: '2020-01-01T13:00:00-03:00' }],
    ['horário fechado', { dataHora: quartaFeira('08:00') }],
    ['data inválida', { dataHora: 'ontem' }],
    ['fim de semana', { dataHora: '2099-03-07T13:00:00-03:00' }],
    ['horário fora da grade', { dataHora: quartaFeira('13:15') }],
    ['zero pessoas', { numeroPessoas: 0 }],
    ['mais de 20 pessoas', { numeroPessoas: 21 }],
    ['observação longa demais', { observacoes: 'a'.repeat(501) }],
    ['número de pessoas em texto', { numeroPessoas: 'dois' }],
  ])('recusa %s', async (_, dados) => {
    await reservar(dados).expect(400);
  });

  it('aceita o último horário e o número máximo de pessoas', async () => {
    await reservar({ dataHora: quartaFeira('22:00'), numeroPessoas: 20 }).expect(201);
  });

  it('indica o campo recusado por uma regra', async () => {
    const { body } = await reservar({ dataHora: quartaFeira('16:00') }).expect(400);
    expect(body.campos).toMatchObject([{ campo: 'dataHora' }]);
  });

  it('aceita uma reserva ativa por dia, e outra depois de cancelar', async () => {
    // Às 22:00 já é o dia seguinte em UTC, mas ainda é o mesmo dia no restaurante.
    const { body } = await reservar({ dataHora: quartaFeira('22:00') }).expect(201);
    await reservar({ dataHora: quartaFeira('12:00') }).expect(409);
    await api.put(`/api/reservas/${body.id}`).set(auth).send({ status: 'cancelada' }).expect(204);
    await reservar().expect(201);
  });
});

describe('atualizar e excluir', () => {
  it('altera somente os campos enviados', async () => {
    const { body } = await reservar().expect(201);
    await api.put(`/api/reservas/${body.id}`).set(auth).send({ numeroPessoas: 6 }).expect(204);
    const lista = await api.get('/api/reservas').set(auth);
    expect(lista.body.itens[0]).toMatchObject({ numeroPessoas: 6, status: 'pendente' });
  });

  it('aplica as regras de data também na edição', async () => {
    const { body } = await reservar().expect(201);
    const alterar = (dataHora: string) => api.put(`/api/reservas/${body.id}`).set(auth).send({ dataHora });
    await alterar(quartaFeira('16:00')).expect(400);
    await alterar('2020-01-01T13:00:00-03:00').expect(400);
    await alterar(quartaFeira('19:30')).expect(204);
  });

  it('não deixa mover uma reserva para um dia que já tem outra', async () => {
    const outroDia = '2099-03-04T13:00:00-03:00';
    await reservar({ dataHora: outroDia }).expect(201);
    const { body } = await reservar().expect(201);
    await api.put(`/api/reservas/${body.id}`).set(auth).send({ dataHora: outroDia }).expect(409);
  });

  it('guarda, mantém e apaga as observações', async () => {
    const { body } = await reservar({ observacoes: ' Aniversário ' }).expect(201);
    const alterar = (dados: object) => api.put(`/api/reservas/${body.id}`).set(auth).send(dados).expect(204);
    const observacoes = async () => (await api.get('/api/reservas').set(auth)).body.itens[0].observacoes;
    await alterar({ numeroPessoas: 5 });
    expect(await observacoes()).toBe('Aniversário');
    await alterar({ observacoes: '' });
    expect(await observacoes()).toBeNull();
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
  await api.delete(`/api/clientes/${clienteId}`).set(auth).expect(204);

  const { rows } = await db.query(
    'SELECT (SELECT count(*)::int FROM usuarios) AS usuarios, (SELECT count(*)::int FROM reservas) AS reservas',
  );
  expect(rows[0]).toEqual({ usuarios: 0, reservas: 0 });
});
