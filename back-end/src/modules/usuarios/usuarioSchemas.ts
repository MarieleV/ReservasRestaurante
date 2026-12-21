import { z } from 'zod';

const TAMANHO_NOME = 100;
const TAMANHO_EMAIL = 100;
const TAMANHO_TELEFONE = 20;

const nome = z
  .string('Informe o nome.')
  .trim()
  .min(1, 'Informe o nome.')
  .max(TAMANHO_NOME, `Use até ${TAMANHO_NOME} caracteres.`);
const email = z.email('Informe um e-mail válido.').max(TAMANHO_EMAIL, `Use até ${TAMANHO_EMAIL} caracteres.`);
const senha = z.string('Informe a senha.').min(1, 'Informe a senha.');

export const telefone = z
  .string('Informe o telefone.')
  .trim()
  .min(1, 'Informe o telefone.')
  .max(TAMANHO_TELEFONE, `Use até ${TAMANHO_TELEFONE} caracteres.`);

export const novoUsuarioSchema = z.object({
  nome,
  email,
  cpf: z.string('Informe o CPF.').regex(/^\d{11}$/, 'Informe os 11 números do CPF, sem pontos nem traço.'),
  telefone: telefone.nullish(),
  senha,
});

export const alteracaoUsuarioSchema = z.object({
  nome,
  email,
  telefone: telefone.nullish(),
  senha: senha.optional(),
});

export type DadosNovoUsuario = z.infer<typeof novoUsuarioSchema>;
export type DadosAlteracaoUsuario = z.infer<typeof alteracaoUsuarioSchema>;
