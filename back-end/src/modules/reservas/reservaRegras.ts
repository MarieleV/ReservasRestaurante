import HttpError from '../../errors/HttpError.ts';
import type { StatusReserva } from './reservaRepository.ts';

/** Fuso do restaurante. Dia e horário são sempre calculados nele, qualquer que seja o fuso do servidor. */
export const FUSO_RESTAURANTE = 'America/Sao_Paulo';

export const MAXIMO_PESSOAS = 20;
export const CAPACIDADE_POR_HORARIO = 15;

export const HORARIOS = [
  ...['12:00', '12:30', '13:00', '13:30', '14:00', '14:30'],
  ...['19:00', '19:30', '20:00', '20:30', '21:00', '21:30', '22:00'],
];

const FIM_DE_SEMANA = ['Sat', 'Sun'];

const formatador = new Intl.DateTimeFormat('en-US', {
  timeZone: FUSO_RESTAURANTE,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Dia da semana e horário no relógio do restaurante. */
function noRestaurante(dataHora: Date) {
  const partes = Object.fromEntries(formatador.formatToParts(dataHora).map(({ type, value }) => [type, value]));
  return { diaDaSemana: partes.weekday, horario: `${partes.hour}:${partes.minute}` };
}

/** Por que o restaurante não aceita reserva neste momento, ou `null` se aceita. */
export function motivoDaRecusa(dataHora: Date, agora = new Date()): string | null {
  if (dataHora <= agora) return 'Escolha uma data e um horário que ainda não passaram.';

  const { diaDaSemana, horario } = noRestaurante(dataHora);
  if (FIM_DE_SEMANA.includes(diaDaSemana)) return 'O restaurante abre de segunda a sexta. Escolha outra data.';
  if (!HORARIOS.includes(horario)) {
    return 'Escolha um horário das 12:00 às 14:30 ou das 19:00 às 22:00, a cada 30 minutos.';
  }
  return null;
}

/** Confere se o restaurante atende na data e no horário pedidos. */
export function exigirHorarioDeAtendimento(dataHora: Date, agora = new Date()) {
  const mensagem = motivoDaRecusa(dataHora, agora);
  if (mensagem) throw new HttpError(400, mensagem, [{ campo: 'dataHora', mensagem }]);
}

/**
 * Para onde cada status pode ir. Uma reserva cancelada não muda mais:
 * para voltar, o cliente faz uma reserva nova, e o histórico continua fiel.
 */
const TRANSICOES: Record<StatusReserva, readonly StatusReserva[]> = {
  pendente: ['confirmada', 'cancelada'],
  confirmada: ['cancelada'],
  cancelada: [],
};

export function exigirTransicaoValida(de: StatusReserva, para: StatusReserva) {
  if (de === 'cancelada') throw new HttpError(409, 'Esta reserva foi cancelada e não pode mais ser alterada.');
  if (de !== para && !TRANSICOES[de].includes(para)) {
    throw new HttpError(409, `Uma reserva ${de} não pode passar para ${para}.`);
  }
}
