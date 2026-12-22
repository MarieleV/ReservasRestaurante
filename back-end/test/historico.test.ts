import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { api, db, entrarComoAdmin, entrarComoCliente, limparBanco } from './api.ts';

let ana: Awaited<ReturnType<typeof entrarComoCliente>>;
let admin: Awaited<ReturnType<typeof entrarComoAdmin>>;
let reserva: string;

beforeEach(async () => {
  await limparBanco();
  ana = await entrarComoCliente();
  admin = await entrarComoAdmin();
  const { body } = await api
    .post('/api/reservas')
    .set(ana.auth)
    .send({ numeroPessoas: 2, dataHora: '2099-03-04T13:00:00-03:00' })
    .expect(201);
  reserva = `/api/reservas/${body.id}`;
});
afterAll(() => db.end());

async function eventos() {
  const { rows } = await db.query(
    `SELECT status_anterior AS de, status_novo AS para, autor FROM reservas_eventos ORDER BY id`,
  );
  return rows;
}

/** Quantas consultas estão paradas, esperando outra transação liberar uma linha. */
async function esperandoBloqueio() {
  const { rows } = await db.query<{ total: number }>(
    "SELECT count(*)::int AS total FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'",
  );
  return rows[0].total;
}

const CRIACAO = { de: null, para: 'pendente', autor: 'cliente' };

describe('histórico de status', () => {
  it('registra a criação', async () => {
    expect(await eventos()).toEqual([CRIACAO]);
  });

  it('registra cada mudança de status com quem a fez', async () => {
    await api.put(reserva).set(admin.auth).send({ status: 'confirmada' }).expect(204);
    await api.put(reserva).set(ana.auth).send({ status: 'cancelada' }).expect(204);
    expect(await eventos()).toEqual([
      CRIACAO,
      { de: 'pendente', para: 'confirmada', autor: 'admin' },
      { de: 'confirmada', para: 'cancelada', autor: 'cliente' },
    ]);
  });

  it('não registra evento quando o status não muda', async () => {
    await api.put(reserva).set(ana.auth).send({ numeroPessoas: 4, observacoes: 'Janela' }).expect(204);
    await api.put(reserva).set(admin.auth).send({ status: 'pendente' }).expect(204);
    expect(await eventos()).toEqual([CRIACAO]);
  });

  it.each([
    ['confirmada', 'pendente'],
    ['cancelada', 'confirmada'],
    ['cancelada', 'pendente'],
  ])('recusa de %s para %s com 409 e sem evento', async (de, para) => {
    await api.put(reserva).set(admin.auth).send({ status: de }).expect(204);
    const antes = await eventos();
    await api.put(reserva).set(admin.auth).send({ status: para }).expect(409);
    expect(await eventos()).toEqual(antes);
  });

  it('não altera uma reserva cancelada', async () => {
    await api.delete(reserva).set(ana.auth).expect(204);
    await api.put(reserva).set(ana.auth).send({ numeroPessoas: 3 }).expect(409);
    await api.delete(reserva).set(ana.auth).expect(409);
    expect(await eventos()).toHaveLength(2);
  });
});

describe('cancelamento', () => {
  it('DELETE cancela a reserva, que continua na lista', async () => {
    await api.delete(reserva).set(ana.auth).expect(204);
    const { body } = await api.get('/api/reservas').set(ana.auth).expect(200);
    expect(body.itens).toMatchObject([{ status: 'cancelada' }]);
    expect(await eventos()).toEqual([CRIACAO, { de: 'pendente', para: 'cancelada', autor: 'cliente' }]);
  });

  it('pedidos simultâneos cancelam uma vez só', async () => {
    // Uma transação segura a reserva até os dois pedidos estarem esperando por ela.
    // Assim eles se sobrepõem de verdade, e não por sorte.
    const bloqueio = await db.connect();
    try {
      await bloqueio.query('BEGIN');
      await bloqueio.query('SELECT 1 FROM reservas FOR UPDATE');
      const pedidos = Promise.all([api.delete(reserva).set(ana.auth), api.delete(reserva).set(ana.auth)]);
      await expect.poll(esperandoBloqueio).toBe(2);
      await bloqueio.query('COMMIT');

      const respostas = await pedidos;
      expect(respostas.map((r) => r.status).sort()).toEqual([204, 409]);
      expect(await eventos()).toHaveLength(2);
    } finally {
      bloqueio.release();
    }
  });
});

describe('proteção no banco', () => {
  it('impede alterar ou apagar um evento', async () => {
    await expect(db.query(`UPDATE reservas_eventos SET autor = 'admin'`)).rejects.toThrow('não pode ser alterado');
    await expect(db.query('DELETE FROM reservas_eventos')).rejects.toThrow('não pode ser alterado');
    expect(await eventos()).toEqual([CRIACAO]);
  });

  it('apaga o histórico junto com a conta do cliente', async () => {
    await api.delete(`/api/usuarios/${ana.userId}`).set(ana.auth).expect(204);
    expect(await eventos()).toEqual([]);
  });

  it('atualiza atualizado_em somente quando a linha muda', async () => {
    const consultar = async () =>
      (await db.query('SELECT criado_em AS "criadoEm", atualizado_em AS "atualizadoEm" FROM reservas')).rows[0];
    const inicio = await consultar();
    expect(inicio.atualizadoEm).toEqual(inicio.criadoEm);

    await db.query('UPDATE reservas SET status = status');
    expect((await consultar()).atualizadoEm).toEqual(inicio.atualizadoEm);

    await api.put(reserva).set(admin.auth).send({ status: 'confirmada' }).expect(204);
    expect((await consultar()).atualizadoEm.getTime()).toBeGreaterThan(inicio.atualizadoEm.getTime());
  });
});
