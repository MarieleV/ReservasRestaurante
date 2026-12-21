import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ANA, api, db, entrarComoCliente, limparBanco } from './api.ts';

let auth: { Authorization: string };

beforeAll(async () => {
  await limparBanco();
  ({ auth } = await entrarComoCliente());
});
afterAll(() => db.end());

const nomesDosCampos = (body: { campos: { campo: string }[] }) => body.campos.map((c) => c.campo);

describe('erros de validação', () => {
  it('indica todos os campos com problema de uma vez', async () => {
    const { body } = await api
      .post('/api/clientes')
      .send({ ...ANA, nome: ' ', email: 'ana', cpf: '529.982.247-25' })
      .expect(400);
    expect(body).toEqual({
      message: 'Há dados inválidos na requisição.',
      campos: [
        { campo: 'nome', mensagem: 'Informe o nome.' },
        { campo: 'email', mensagem: 'Informe um e-mail válido.' },
        { campo: 'cpf', mensagem: 'Informe os 11 números do CPF, sem pontos nem traço.' },
      ],
    });
  });

  it('trata requisição sem corpo como campos ausentes', async () => {
    const { body } = await api.post('/api/auth/login').expect(400);
    expect(nomesDosCampos(body)).toEqual(['email', 'senha']);
  });

  it('exige telefone somente no cadastro de cliente', async () => {
    const dados = { ...ANA, email: 'semtelefone@email.com', cpf: '11144477735', telefone: undefined };
    const { body } = await api.post('/api/clientes').send(dados).expect(400);
    expect(nomesDosCampos(body)).toEqual(['telefone']);
    await api.post('/api/usuarios').send(dados).expect(201);
  });

  it('exige o fuso na data da reserva', async () => {
    const reserva = { numeroPessoas: 2, dataHora: '2099-03-04T13:00:00' };
    const { body } = await api.post('/api/reservas').set(auth).send(reserva).expect(400);
    expect(nomesDosCampos(body)).toEqual(['dataHora']);
  });

  it.each(['abc', '0', '1.5', '-1', '99999999999'])('recusa o id %s', async (id) => {
    const { body } = await api.get(`/api/usuarios/${id}`).set(auth).expect(400);
    expect(nomesDosCampos(body)).toEqual(['id']);
  });
});

it('atualiza o usuário e mantém a senha quando ela não é enviada', async () => {
  const { userId, auth } = await entrarComoCliente({ ...ANA, email: 'bia@email.com', cpf: '39053344705' });
  await api.put(`/api/usuarios/${userId}`).set(auth).send({ nome: 'Bia', email: 'bia@email.com' }).expect(204);

  const { body } = await api.get(`/api/usuarios/${userId}`).set(auth).expect(200);
  expect(body).toMatchObject({ nome: 'Bia', telefone: ANA.telefone });
  await api.post('/api/auth/login').send({ email: 'bia@email.com', senha: ANA.senha }).expect(200);
});
