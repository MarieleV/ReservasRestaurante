const HttpError = require('../../errors/HttpError');
const Usuario = require('./usuarioModel');

const naoEncontrado = () => new HttpError(404, 'Usuário não encontrado.');

exports.criar = async (req, res) => {
  const { nome, cpf, email, telefone, senha } = req.body ?? {};
  if (!nome || !cpf || !email || !senha) throw new HttpError(400, 'Informe nome, CPF, e-mail e senha.');

  const id = await Usuario.criar({ nome, cpf, email, telefone, senha: String(senha) });
  res.status(201).json({ id });
};

exports.listar = async (req, res) => {
  res.json(await Usuario.listarTodos());
};

exports.buscarPorId = async (req, res) => {
  const usuario = await Usuario.buscarPorId(req.params.id);
  if (!usuario) throw naoEncontrado();
  res.json(usuario);
};

exports.atualizar = async (req, res) => {
  const { nome, email, telefone, senha } = req.body ?? {};
  if (!nome || !email) throw new HttpError(400, 'Informe nome e e-mail.');

  const atualizado = await Usuario.atualizar(req.params.id, { nome, email, telefone, senha: senha && String(senha) });
  if (!atualizado) throw naoEncontrado();
  res.status(204).end();
};

exports.excluir = async (req, res) => {
  if (!(await Usuario.excluir(req.params.id))) throw naoEncontrado();
  res.status(204).end();
};
