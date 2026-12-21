import type { z } from 'zod';
import { novoUsuarioSchema, telefone } from '../usuarios/usuarioSchemas.ts';

/** O restaurante precisa do telefone para falar com o cliente, então aqui ele é obrigatório. */
export const novoClienteSchema = novoUsuarioSchema.extend({ telefone });

export type DadosNovoCliente = z.infer<typeof novoClienteSchema>;
