import { z } from 'zod';
import { somenteNumeros } from '../../validation/cpf.ts';

const TAMANHO_NOME = 100;
const TAMANHO_EMAIL = 100;

export const nome = z
  .string('Informe o nome.')
  .trim()
  .min(1, 'Informe o nome.')
  .max(TAMANHO_NOME, `Use até ${TAMANHO_NOME} caracteres.`);

/** Guardado em minúsculas, para `Ana@email.com` e `ana@email.com` serem a mesma conta. */
export const email = z
  .string('Informe um e-mail válido.')
  .trim()
  .toLowerCase()
  .pipe(z.email('Informe um e-mail válido.').max(TAMANHO_EMAIL, `Use até ${TAMANHO_EMAIL} caracteres.`));

/** Guardado só com DDD e número. Aceita pontuação e o código do Brasil. */
export const telefone = z
  .string('Informe o telefone.')
  .regex(/^[\d\s()+.-]*$/, 'Informe o telefone com DDD, somente com números.')
  .transform((valor) => somenteNumeros(valor).replace(/^55(?=\d{10,11}$)/, ''))
  .pipe(z.string().regex(/^\d{10,11}$/, 'Informe o telefone com DDD, com 10 ou 11 números.'));

export const senha = z.string('Informe a senha.').min(1, 'Informe a senha.');

export const alteracaoUsuarioSchema = z.object({
  nome,
  email,
  telefone: telefone.nullish(),
  senha: senha.optional(),
});

export type DadosAlteracaoUsuario = z.infer<typeof alteracaoUsuarioSchema>;
