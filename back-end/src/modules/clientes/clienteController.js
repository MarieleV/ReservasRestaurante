const HttpError = require('../../errors/HttpError');
const Usuario = require('../usuarios/usuarioModel');
const Cliente = require('./clienteModel');

exports.criar = async (req, res) => {
  const { nome, email, telefone, cpf, senha } = req.body ?? {};
  if (!nome || !email || !telefone || !cpf || !senha) {
    throw new HttpError(400, 'Informe nome, e-mail, telefone, CPF e senha.');
  }

  const usuarioId = await Usuario.criar({ nome, email, telefone, cpf, senha: String(senha) });
  const id = await Cliente.criar(usuarioId);
  res.status(201).json({ id });
};

exports.listar = async (req, res) => {
  res.json(await Cliente.listarTodos());
};

exports.excluir = async (req, res) => {
  if (!(await Cliente.excluir(req.params.id))) throw new HttpError(404, 'Cliente não encontrado.');
  res.status(204).end();
};
