import type { RequestHandler } from 'express';
import HttpError from '../../errors/HttpError.ts';
import Usuario, { type NovoUsuario } from '../usuarios/usuarioModel.ts';
import Cliente from './clienteModel.ts';

export const criar: RequestHandler = async (req, res) => {
  const { nome, email, telefone, cpf, senha } = (req.body ?? {}) as Partial<NovoUsuario>;
  if (!nome || !email || !telefone || !cpf || !senha) {
    throw new HttpError(400, 'Informe nome, e-mail, telefone, CPF e senha.');
  }

  const usuarioId = await Usuario.criar({ nome, email, telefone, cpf, senha: String(senha) });
  const id = await Cliente.criar(usuarioId);
  res.status(201).json({ id });
};

export const listar: RequestHandler = async (_req, res) => {
  res.json(await Cliente.listarTodos());
};

export const excluir: RequestHandler<{ id: string }> = async (req, res) => {
  if (!(await Cliente.excluir(req.params.id))) throw new HttpError(404, 'Cliente não encontrado.');
  res.status(204).end();
};
