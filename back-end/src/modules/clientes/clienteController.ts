import type { RequestHandler } from 'express';
import { parametroId, validar } from '../../validation/validar.ts';
import { filtroClientesSchema, novoClienteSchema } from './clienteSchemas.ts';
import * as clienteService from './clienteService.ts';

export const criar: RequestHandler = async (req, res) => {
  const id = await clienteService.criar(validar(novoClienteSchema, req.body));
  res.status(201).json({ id });
};

export const listar: RequestHandler = async (req, res) => {
  res.json(await clienteService.listar(validar(filtroClientesSchema, req.query)));
};

export const excluir: RequestHandler = async (req, res) => {
  const { id } = validar(parametroId, req.params);
  await clienteService.excluir(req.usuario, id);
  res.status(204).end();
};
