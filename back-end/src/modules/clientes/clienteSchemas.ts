import { z } from 'zod';
import { busca } from '../../validation/busca.ts';
import { cpfValido, somenteNumeros } from '../../validation/cpf.ts';
import { paginacaoSchema } from '../../validation/paginacao.ts';
import { email, nome, senha, telefone } from '../usuarios/usuarioSchemas.ts';

export const novoClienteSchema = z.object({
  nome,
  email,
  cpf: z.string('Informe o CPF.').trim().refine(cpfValido, 'Informe um CPF válido.').transform(somenteNumeros),
  telefone,
  senha,
});

/** `busca` procura no nome, no e-mail e nos números do CPF. */
export const filtroClientesSchema = paginacaoSchema.extend({ busca });

export type DadosNovoCliente = z.infer<typeof novoClienteSchema>;
export type FiltroClientes = z.infer<typeof filtroClientesSchema>;
