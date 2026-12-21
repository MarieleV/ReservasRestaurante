import type { RequestHandler } from 'express';
import { parametroId, validar } from '../../validation/validar.ts';
import { alteracaoReservaSchema, novaReservaSchema } from './reservaSchemas.ts';
import * as reservaService from './reservaService.ts';

export const criar: RequestHandler = async (req, res) => {
  const id = await reservaService.criar(req.usuario, validar(novaReservaSchema, req.body));
  res.status(201).json({ id });
};

export const listar: RequestHandler = async (req, res) => {
  res.json(await reservaService.listar(req.usuario));
};

export const atualizar: RequestHandler = async (req, res) => {
  const { id } = validar(parametroId, req.params);
  await reservaService.atualizar(req.usuario, id, validar(alteracaoReservaSchema, req.body));
  res.status(204).end();
};

export const cancelar: RequestHandler = async (req, res) => {
  const { id } = validar(parametroId, req.params);
  await reservaService.cancelar(req.usuario, id);
  res.status(204).end();
};
