import { z } from 'zod';
import { STATUS_RESERVA } from './reservaRepository.ts';

const MENSAGEM_PESSOAS = 'Informe um número inteiro maior que zero.';

const numeroPessoas = z.int(MENSAGEM_PESSOAS).min(1, MENSAGEM_PESSOAS);

// O fuso é obrigatório: sem ele, o horário dependeria da configuração do servidor.
const dataHora = z.iso
  .datetime({ offset: true, error: 'Informe data e hora com fuso, como 2027-03-03T19:30:00-03:00.' })
  .transform((valor) => {
    const data = new Date(valor);
    data.setSeconds(0, 0);
    return data;
  });

export const novaReservaSchema = z.object({ numeroPessoas, dataHora });

export const alteracaoReservaSchema = z
  .object({
    numeroPessoas,
    dataHora,
    status: z.enum(STATUS_RESERVA, `Use um destes valores: ${STATUS_RESERVA.join(', ')}.`),
  })
  .partial()
  .refine((dados) => Object.values(dados).some((valor) => valor !== undefined), {
    error: 'Informe ao menos um campo para atualizar.',
  });

export type DadosNovaReserva = z.infer<typeof novaReservaSchema>;
export type DadosAlteracaoReserva = z.infer<typeof alteracaoReservaSchema>;
