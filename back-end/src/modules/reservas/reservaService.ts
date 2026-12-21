import HttpError from '../../errors/HttpError.ts';
import clienteRepository from '../clientes/clienteRepository.ts';
import reservaRepository from './reservaRepository.ts';
import type { DadosAlteracaoReserva, DadosNovaReserva } from './reservaSchemas.ts';

const HORARIO_ABERTURA = 10;
const HORARIO_FECHAMENTO = 22;

const naoEncontrada = () => new HttpError(404, 'Reserva não encontrada.');

export async function criar(usuarioId: number, { numeroPessoas, dataHora }: DadosNovaReserva) {
  const cliente = await clienteRepository.buscarPorUsuario(usuarioId);
  if (!cliente) throw new HttpError(403, 'Somente clientes podem fazer reservas.');

  if (dataHora < new Date()) throw new HttpError(400, 'Não é possível reservar para uma data passada.');
  if (dataHora.getHours() < HORARIO_ABERTURA || dataHora.getHours() >= HORARIO_FECHAMENTO) {
    throw new HttpError(400, `Reservas somente entre ${HORARIO_ABERTURA}h e ${HORARIO_FECHAMENTO}h.`);
  }
  if (await reservaRepository.existeAtiva(cliente.id, dataHora)) {
    throw new HttpError(409, 'Você já tem uma reserva para esta data e hora.');
  }

  return reservaRepository.criar({ clienteId: cliente.id, numeroPessoas, dataHora });
}

export const listar = () => reservaRepository.listarTodas();

export async function atualizar(id: number, dados: DadosAlteracaoReserva) {
  if (!(await reservaRepository.atualizar(id, dados))) throw naoEncontrada();
}

export async function excluir(id: number) {
  if (!(await reservaRepository.excluir(id))) throw naoEncontrada();
}
