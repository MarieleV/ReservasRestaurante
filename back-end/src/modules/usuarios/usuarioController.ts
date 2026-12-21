import type { RequestHandler } from 'express';
import { parametroId, validar } from '../../validation/validar.ts';
import { alteracaoUsuarioSchema, novoUsuarioSchema } from './usuarioSchemas.ts';
import * as usuarioService from './usuarioService.ts';

export const criar: RequestHandler = async (req, res) => {
  const id = await usuarioService.criar(validar(novoUsuarioSchema, req.body));
  res.status(201).json({ id });
};

export const listar: RequestHandler = async (_req, res) => {
  res.json(await usuarioService.listar());
};

export const buscarPorId: RequestHandler = async (req, res) => {
  const { id } = validar(parametroId, req.params);
  res.json(await usuarioService.buscarPorId(req.usuario, id));
};

export const atualizar: RequestHandler = async (req, res) => {
  const { id } = validar(parametroId, req.params);
  await usuarioService.atualizar(req.usuario, id, validar(alteracaoUsuarioSchema, req.body));
  res.status(204).end();
};

export const excluir: RequestHandler = async (req, res) => {
  const { id } = validar(parametroId, req.params);
  await usuarioService.excluir(req.usuario, id);
  res.status(204).end();
};
