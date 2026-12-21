import type { RequestHandler } from 'express';
import { validar } from '../../validation/validar.ts';
import { loginSchema } from './authSchemas.ts';
import * as authService from './authService.ts';

export const login: RequestHandler = async (req, res) => {
  res.json(await authService.entrar(validar(loginSchema, req.body)));
};
