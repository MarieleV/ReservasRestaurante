import { z } from 'zod';
import { busca } from '../../validation/busca.ts';
import { paginacaoSchema } from '../../validation/paginacao.ts';
import { MAXIMO_PESSOAS } from './reservaRegras.ts';
import { STATUS_RESERVA } from './reservaRepository.ts';

const MENSAGEM_PESSOAS = `Informe um número de pessoas de 1 a ${MAXIMO_PESSOAS}.`;
const TAMANHO_OBSERVACOES = 500;

const numeroPessoas = z.int(MENSAGEM_PESSOAS).min(1, MENSAGEM_PESSOAS).max(MAXIMO_PESSOAS, MENSAGEM_PESSOAS);

// O fuso é obrigatório: sem ele, o horário dependeria da configuração do servidor.
const dataHora = z.iso
  .datetime({ offset: true, error: 'Informe data e hora com fuso, como 2027-03-03T19:30:00-03:00.' })
  .transform((valor) => {
    const data = new Date(valor);
    data.setSeconds(0, 0);
    return data;
  });

/** Texto vazio e `null` significam sem observações. */
const observacoes = z
  .string('Escreva as observações em texto.')
  .trim()
  .max(TAMANHO_OBSERVACOES, `Use até ${TAMANHO_OBSERVACOES} caracteres.`)
  .transform((texto) => texto || null)
  .nullable();

/** Um dia do calendário do restaurante. */
const dia = z.iso.date('Informe a data no formato 2027-03-03.');
const status = z.enum(STATUS_RESERVA, `Use um destes valores: ${STATUS_RESERVA.join(', ')}.`);

export const novaReservaSchema = z.object({ numeroPessoas, dataHora, observacoes: observacoes.default(null) });

export const alteracaoReservaSchema = z
  .object({
    numeroPessoas,
    dataHora,
    observacoes,
    status,
  })
  .partial()
  .refine((dados) => Object.values(dados).some((valor) => valor !== undefined), {
    error: 'Informe ao menos um campo para atualizar.',
  });

/** `busca` procura no nome e no e-mail de quem reservou. */
export const filtroReservasSchema = paginacaoSchema.extend({ data: dia.optional(), status: status.optional(), busca });

export const disponibilidadeSchema = z.object({ data: dia });

export type DadosNovaReserva = z.infer<typeof novaReservaSchema>;
export type DadosAlteracaoReserva = z.infer<typeof alteracaoReservaSchema>;
export type FiltroReservas = z.infer<typeof filtroReservasSchema>;
