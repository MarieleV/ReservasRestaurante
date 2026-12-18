const HttpError = require('../../errors/HttpError');
const Cliente = require('../clientes/clienteModel');
const Reserva = require('./reservaModel');

const HORARIO_ABERTURA = 10;
const HORARIO_FECHAMENTO = 22;

const naoEncontrada = () => new HttpError(404, 'Reserva não encontrada.');

function lerDataHora(valor) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) throw new HttpError(400, 'Data e hora em formato inválido.');
  data.setSeconds(0, 0);
  return data;
}

exports.criar = async (req, res) => {
  const { numeroPessoas, dataHora } = req.body ?? {};
  if (!Number.isInteger(numeroPessoas) || numeroPessoas <= 0 || !dataHora) {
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

exports.listar = async (req, res) => {
  res.json(await Reserva.listarTodas());
};

exports.atualizar = async (req, res) => {
  const { numeroPessoas, dataHora, status } = req.body ?? {};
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

exports.excluir = async (req, res) => {
  if (!(await Reserva.excluir(req.params.id))) throw naoEncontrada();
  res.status(204).end();
};
