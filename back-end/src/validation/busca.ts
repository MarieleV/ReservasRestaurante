import { z } from 'zod';

const TAMANHO_BUSCA = 100;

/** `?busca=`: texto livre. Vazio é o mesmo que não buscar. */
export const busca = z
  .string('Escreva a busca em texto.')
  .trim()
  .max(TAMANHO_BUSCA, `Use até ${TAMANHO_BUSCA} caracteres na busca.`)
  .transform((texto) => texto || undefined)
  .optional();

/** Padrão para ILIKE que encontra o texto em qualquer posição. `%` e `_` digitados valem como texto. */
export const contendo = (texto: string) => `%${texto.replace(/[\\%_]/g, '\\$&')}%`;
