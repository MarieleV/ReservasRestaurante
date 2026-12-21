import type { RequestHandler } from 'express';
import HttpError from '../../errors/HttpError.ts';
import Usuario, { type NovoUsuario } from './usuarioModel.ts';

const naoEncontrado = () => new HttpError(404, 'Usuário não encontrado.');

export const criar: RequestHandler = async (req, res) => {
  const { nome, cpf, email, telefone, senha } = (req.body ?? {}) as Partial<NovoUsuario>;
  if (!nome || !cpf || !email || !senha) throw new HttpError(400, 'Informe nome, CPF, e-mail e senha.');

  const id = await Usuario.criar({ nome, cpf, email, telefone, senha: String(senha) });
  res.status(201).json({ id });
};

export const listar: RequestHandler = async (_req, res) => {
  res.json(await Usuario.listarTodos());
};

export const buscarPorId: RequestHandler<{ id: string }> = async (req, res) => {
  const usuario = await Usuario.buscarPorId(req.params.id);
  if (!usuario) throw naoEncontrado();
  res.json(usuario);
};

export const atualizar: RequestHandler<{ id: string }> = async (req, res) => {
  const { nome, email, telefone, senha } = (req.body ?? {}) as Partial<NovoUsuario>;
  if (!nome || !email) throw new HttpError(400, 'Informe nome e e-mail.');

  const atualizado = await Usuario.atualizar(req.params.id, { nome, email, telefone, senha: senha && String(senha) });
  if (!atualizado) throw naoEncontrado();
  res.status(204).end();
};

export const excluir: RequestHandler<{ id: string }> = async (req, res) => {
  if (!(await Usuario.excluir(req.params.id))) throw naoEncontrado();
  res.status(204).end();
};
