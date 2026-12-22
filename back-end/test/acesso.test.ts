import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { ANA, BRUNO, api, db, entrarComoAdmin, entrarComoCliente, limparBanco } from './api.ts';

let ana: Awaited<ReturnType<typeof entrarComoCliente>>;
let bruno: typeof ana;
let admin: Awaited<ReturnType<typeof entrarComoAdmin>>;
let reservaDaAna: number;

const reservar = async (auth: typeof ana.auth) => {
  const reserva = { numeroPessoas: 2, dataHora: '2099-03-04T13:00:00-03:00' };
  const { body } = await api.post('/api/reservas').set(auth).send(reserva).expect(201);
  return body.id as number;
};
const listarReservas = async (auth: typeof ana.auth) =>
  (await api.get('/api/reservas').set(auth).expect(200)).body.itens;

beforeEach(async () => {
  await limparBanco();
  ana = await entrarComoCliente(ANA);
  bruno = await entrarComoCliente(BRUNO);
  admin = await entrarComoAdmin();
  reservaDaAna = await reservar(ana.auth);
});
afterAll(() => db.end());

describe('cliente e os dados de outra pessoa', () => {
  it('vê somente as próprias reservas', async () => {
    const reservaDoBruno = await reservar(bruno.auth);
    expect(await listarReservas(ana.auth)).toMatchObject([{ id: reservaDaAna }]);
    expect(await listarReservas(bruno.auth)).toMatchObject([{ id: reservaDoBruno }]);
  });

  it('não altera nem exclui a reserva de outra pessoa', async () => {
    await api.put(`/api/reservas/${reservaDaAna}`).set(bruno.auth).send({ numeroPessoas: 9 }).expect(404);
    await api.put(`/api/reservas/${reservaDaAna}`).set(bruno.auth).send({ status: 'cancelada' }).expect(404);
    await api.delete(`/api/reservas/${reservaDaAna}`).set(bruno.auth).expect(404);
    expect(await listarReservas(ana.auth)).toMatchObject([{ numeroPessoas: 2, status: 'pendente' }]);
  });

  it('não vê, altera nem exclui a conta de outra pessoa', async () => {
    const conta = `/api/usuarios/${ana.userId}`;
    await api.get(conta).set(bruno.auth).expect(404);
    await api.put(conta).set(bruno.auth).send({ nome: 'X', email: 'x@email.com', senha: 'x' }).expect(404);
    await api.delete(conta).set(bruno.auth).expect(404);
    await api.delete(`/api/clientes/${ana.clienteId}`).set(bruno.auth).expect(404);

    const { body } = await api.get(conta).set(ana.auth).expect(200);
    expect(body).toMatchObject({ nome: ANA.nome, email: ANA.email });
    await api.post('/api/auth/login').send({ email: ANA.email, senha: ANA.senha }).expect(200);
  });

  it('recebe a mesma resposta para uma conta de outra pessoa e uma que não existe', async () => {
    const alheia = await api.get(`/api/usuarios/${ana.userId}`).set(bruno.auth);
    const inexistente = await api.get('/api/usuarios/999999').set(bruno.auth);
    expect([alheia.status, alheia.body]).toEqual([inexistente.status, inexistente.body]);
  });
});

describe('cliente e as ações do restaurante', () => {
  it.each(['/api/usuarios', '/api/clientes'])('não lista %s', async (rota) => {
    await api.get(rota).set(ana.auth).expect(403);
  });

  it('cancela a própria reserva, mas não a confirma', async () => {
    const reserva = `/api/reservas/${reservaDaAna}`;
    await api.put(reserva).set(ana.auth).send({ status: 'confirmada' }).expect(403);
    expect(await listarReservas(ana.auth)).toMatchObject([{ status: 'pendente' }]);
    await api.put(reserva).set(ana.auth).send({ status: 'cancelada' }).expect(204);
  });

  it('exclui a própria conta, e a sessão deixa de valer', async () => {
    await api.delete(`/api/usuarios/${ana.userId}`).set(ana.auth).expect(204);
    await api.get('/api/reservas').set(ana.auth).expect(401);
  });
});

describe('admin', () => {
  it('vê todas as reservas e confirma a de um cliente', async () => {
    await reservar(bruno.auth);
    expect(await listarReservas(admin.auth)).toHaveLength(2);
    await api.put(`/api/reservas/${reservaDaAna}`).set(admin.auth).send({ status: 'confirmada' }).expect(204);
    expect(await listarReservas(ana.auth)).toMatchObject([{ status: 'confirmada' }]);
  });

  it('lista e exclui clientes', async () => {
    expect((await api.get('/api/clientes').set(admin.auth).expect(200)).body.itens).toHaveLength(2);
    expect((await api.get('/api/usuarios').set(admin.auth).expect(200)).body.itens).toHaveLength(3);
    await api.delete(`/api/clientes/${ana.clienteId}`).set(admin.auth).expect(204);
    await api.get(`/api/usuarios/${ana.userId}`).set(admin.auth).expect(404);
  });

  it('não troca a senha de um cliente nem faz reservas', async () => {
    const dados = { nome: 'Ana', email: ANA.email, senha: 'outra' };
    await api.put(`/api/usuarios/${ana.userId}`).set(admin.auth).send(dados).expect(404);
    await api
      .post('/api/reservas')
      .set(admin.auth)
      .send({ numeroPessoas: 2, dataHora: '2099-03-04T13:00:00-03:00' })
      .expect(403);
  });

  it('perde o acesso assim que o papel é retirado', async () => {
    await db.query('DELETE FROM administradores');
    await api.get('/api/clientes').set(admin.auth).expect(403);
    await api.get('/api/reservas').set(admin.auth).expect(403);
  });
});

it('exige login em todas as rotas protegidas', async () => {
  const rotas = [
    api.get('/api/reservas'),
    api.post('/api/reservas'),
    api.put('/api/reservas/1'),
    api.delete('/api/reservas/1'),
    api.get('/api/clientes'),
    api.delete('/api/clientes/1'),
    api.get('/api/usuarios'),
    api.get('/api/usuarios/1'),
    api.put('/api/usuarios/1'),
    api.delete('/api/usuarios/1'),
  ];
  for (const rota of rotas) await rota.expect(401);
});
