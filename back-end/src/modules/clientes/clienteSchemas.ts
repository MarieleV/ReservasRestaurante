import { z } from 'zod';
import { cpfValido, somenteNumeros } from '../../validation/cpf.ts';
import { email, nome, senha, telefone } from '../usuarios/usuarioSchemas.ts';

export const novoClienteSchema = z.object({
  nome,
  email,
  cpf: z.string('Informe o CPF.').trim().refine(cpfValido, 'Informe um CPF válido.').transform(somenteNumeros),
  telefone,
  senha,
});

export type DadosNovoCliente = z.infer<typeof novoClienteSchema>;
