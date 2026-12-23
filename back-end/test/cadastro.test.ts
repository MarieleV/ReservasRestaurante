import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import clienteRepository from '../src/modules/clientes/clienteRepository.ts';
import { cpfValido } from '../src/validation/cpf.ts';
import { ANA, BRUNO, api, db, entrarComoCliente, limparBanco } from './api.ts';

const cadastrar = (dados: object) => api.post('/api/clientes').send(dados);
const usuarios = async () => (await db.query('SELECT * FROM usuarios')).rows;

beforeEach(async () => {
  vi.restoreAllMocks();
  await limparBanco();
});
afterAll(() => db.end());

describe('cadastro', () => {
  it('guarda a senha somente como hash', async () => {
    await cadastrar(ANA).expect(201);
    expect(await usuarios()).toMatchObject([{ senha_hash: expect.stringMatching(/^\$2b\$/) }]);
  });

  it('não deixa um usuário pela metade se o segundo passo falhar', async () => {
    const criar = vi.spyOn(clienteRepository, 'criar').mockRejectedValueOnce(new Error('falha forçada'));
    await cadastrar(ANA).expect(500);
    expect(criar).toHaveBeenCalledOnce();
    expect(await usuarios()).toHaveLength(0);
    // Os dados continuam livres para uma nova tentativa.
    await cadastrar(ANA).expect(201);
  });

  it('recusa e-mail e CPF repetidos, mesmo escritos de outra forma', async () => {
    await cadastrar(ANA).expect(201);
    const email = await cadastrar({ ...BRUNO, email: ' ANA@Email.com ' }).expect(409);
    const cpf = await cadastrar({ ...BRUNO, cpf: '529.982.247-25' }).expect(409);
    expect(email.body.message).toBe('Este e-mail já está em uso.');
    expect(cpf.body.message).toBe('Este CPF já está em uso.');
    // O campo vai junto, para a interface mostrar o motivo ao lado dele.
    expect(email.body.campos).toEqual([{ campo: 'email', mensagem: 'Este e-mail já está em uso.' }]);
    expect(cpf.body.campos).toEqual([{ campo: 'cpf', mensagem: 'Este CPF já está em uso.' }]);
    expect(await usuarios()).toHaveLength(1);
  });

  it('aceita só um de vários cadastros iguais e simultâneos', async () => {
    const respostas = await Promise.all(Array.from({ length: 5 }, () => cadastrar(ANA)));
    expect(respostas.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    expect((await db.query('SELECT 1 FROM clientes')).rows).toHaveLength(1);
  });

  it('tem um único endereço', async () => {
    const { auth } = await entrarComoCliente();
    await api.post('/api/usuarios').set(auth).send(BRUNO).expect(404);
  });
});

describe('normalização', () => {
  it('guarda e-mail em minúsculas e CPF e telefone só com números', async () => {
    await cadastrar({ ...ANA, email: ' Ana@Email.com', cpf: '529.982.247-25', telefone: '+55 (11) 99001-2345' }).expect(
      201,
    );
    expect(await usuarios()).toMatchObject([{ email: 'ana@email.com', cpf: '52998224725', telefone: '11990012345' }]);
    await api.post('/api/auth/login').send({ email: 'ANA@EMAIL.COM', senha: ANA.senha }).expect(200);
  });

  it('vale também ao alterar a conta', async () => {
    const { auth, userId } = await entrarComoCliente();
    const dados = { nome: 'Ana', email: 'NOVA@email.com', telefone: '(55) 3333-4444' };
    await api.put(`/api/usuarios/${userId}`).set(auth).send(dados).expect(204);
    // 55 aqui é o DDD, não o código do Brasil.
    expect(await usuarios()).toMatchObject([{ email: 'nova@email.com', telefone: '5533334444' }]);
  });
});

describe('CPF', () => {
  it.each(['52998224725', '529.982.247-25', '11144477735', '00000000191'])('aceita %s', (cpf) => {
    expect(cpfValido(cpf)).toBe(true);
  });

  it.each(['52998224724', '52998224735', '11111111111', '5299822472', '529982247255', '529-982-247.25', 'abc', ''])(
    'recusa "%s"',
    (cpf) => {
      expect(cpfValido(cpf)).toBe(false);
    },
  );
});
