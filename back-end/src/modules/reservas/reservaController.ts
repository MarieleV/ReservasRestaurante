import type { RequestHandler } from 'express';
import HttpError from '../../errors/HttpError.ts';
import Cliente from '../clientes/clienteModel.ts';
import Reserva, { type StatusReserva } from './reservaModel.ts';

const HORARIO_ABERTURA = 10;
const HORARIO_FECHAMENTO = 22;

const naoEncontrada = () => new HttpError(404, 'Reserva não encontrada.');

/** Formato esperado do corpo. A validação completa dos tipos entra com o Zod. */
interface CorpoReserva {
  numeroPessoas?: number;
  dataHora?: string;
  status?: StatusReserva;
}

function lerDataHora(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) throw new HttpError(400, 'Data e hora em formato inválido.');
  data.setSeconds(0, 0);
  return data;
}

export const criar: RequestHandler = async (req, res) => {
  const { numeroPessoas, dataHora } = (req.body ?? {}) as CorpoReserva;
  if (numeroPessoas === undefined || !Number.isInteger(numeroPessoas) || numeroPessoas <= 0 || !dataHora) {
    throw new HttpError(400, 'Informe o número de pessoas e a data e hora da reserva.');
  }

  const cliente = await Cliente.buscarPorUsuario(req.userId);
  if (!cliente) throw new HttpError(403, 'Somente clientes podem fazer reservas.');

  const data = lerDataHora(dataHora);
  if (data < new Date()) throw new HttpError(400, 'Não é possível reservar para uma data passada.');
  if (data.getHours() < HORARIO_ABERTURA || data.getHours() >= HORARIO_FECHAMENTO) {
    throw new HttpError(400, `Reservas somente entre ${HORARIO_ABERTURA}h e ${HORARIO_FECHAMENTO}h.`);
  }
  if (await Reserva.existeAtiva(cliente.id, data)) {
    throw new HttpError(409, 'Você já tem uma reserva para esta data e hora.');
  }

  const id = await Reserva.criar({ clienteId: cliente.id, numeroPessoas, dataHora: data });
  res.status(201).json({ id });
};

export const listar: RequestHandler = async (_req, res) => {
  res.json(await Reserva.listarTodas());
};

export const atualizar: RequestHandler<{ id: string }> = async (req, res) => {
  const { numeroPessoas, dataHora, status } = (req.body ?? {}) as CorpoReserva;
  if (numeroPessoas === undefined && dataHora === undefined && status === undefined) {
    throw new HttpError(400, 'Informe ao menos um campo para atualizar.');
  }

  const atualizada = await Reserva.atualizar(req.params.id, {
    numeroPessoas,
    dataHora: dataHora === undefined ? undefined : lerDataHora(dataHora),
    status,
  });
  if (!atualizada) throw naoEncontrada();
  res.status(204).end();
};

export const excluir: RequestHandler<{ id: string }> = async (req, res) => {
  if (!(await Reserva.excluir(req.params.id))) throw naoEncontrada();
  res.status(204).end();
};
