import HttpError from '../../errors/HttpError.ts';
import type { UsuarioAutenticado } from '../auth/usuarioAutenticado.ts';
import reservaRepository, { type Alcance } from './reservaRepository.ts';
import type { DadosAlteracaoReserva, DadosNovaReserva } from './reservaSchemas.ts';

const HORARIO_ABERTURA = 10;
const HORARIO_FECHAMENTO = 22;

const naoEncontrada = () => new HttpError(404, 'Reserva não encontrada.');

const alcanceDe = (quem: UsuarioAutenticado): Alcance =>
  quem.papel === 'admin' ? 'todas' : { clienteId: quem.clienteId };

export async function criar(quem: UsuarioAutenticado, { numeroPessoas, dataHora }: DadosNovaReserva) {
  if (quem.papel !== 'cliente') throw new HttpError(403, 'Somente clientes podem fazer reservas.');

  if (dataHora < new Date()) throw new HttpError(400, 'Não é possível reservar para uma data passada.');
  if (dataHora.getHours() < HORARIO_ABERTURA || dataHora.getHours() >= HORARIO_FECHAMENTO) {
    throw new HttpError(400, `Reservas somente entre ${HORARIO_ABERTURA}h e ${HORARIO_FECHAMENTO}h.`);
  }
  if (await reservaRepository.existeAtiva(quem.clienteId, dataHora)) {
    throw new HttpError(409, 'Você já tem uma reserva para esta data e hora.');
  }

  return reservaRepository.criar({ clienteId: quem.clienteId, numeroPessoas, dataHora });
}

export const listar = (quem: UsuarioAutenticado) => reservaRepository.listar(alcanceDe(quem));

export async function atualizar(quem: UsuarioAutenticado, id: number, dados: DadosAlteracaoReserva) {
  // O cliente pode desistir da reserva, mas quem confirma é o restaurante.
  if (quem.papel === 'cliente' && dados.status !== undefined && dados.status !== 'cancelada') {
    throw new HttpError(403, 'Somente o restaurante pode alterar a reserva para este status.');
  }
  if (!(await reservaRepository.atualizar(alcanceDe(quem), id, dados))) throw naoEncontrada();
}

export async function excluir(quem: UsuarioAutenticado, id: number) {
  if (!(await reservaRepository.excluir(alcanceDe(quem), id))) throw naoEncontrada();
}
