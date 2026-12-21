import type { RequestHandler } from 'express';
import { validar } from '../../validation/validar.ts';
import { loginSchema } from './authSchemas.ts';
import * as authService from './authService.ts';
import { apagarSessao, gravarSessao } from './sessaoCookie.ts';

export const login: RequestHandler = async (req, res) => {
  const { token, conta } = await authService.entrar(validar(loginSchema, req.body));
  gravarSessao(res, token);
  res.json(conta);
};

export const consultarConta: RequestHandler = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await authService.descreverConta(req.usuario));
};

export const logout: RequestHandler = (_req, res) => {
  apagarSessao(res);
  res.status(204).end();
};
