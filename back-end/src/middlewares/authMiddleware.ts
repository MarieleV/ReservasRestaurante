import type { RequestHandler } from 'express';
import HttpError from '../errors/HttpError.ts';
import * as authService from '../modules/auth/authService.ts';
import { NOME_COOKIE } from '../modules/auth/sessaoCookie.ts';
import type { Papel } from '../modules/auth/usuarioAutenticado.ts';

/** Exige uma sessão válida e preenche `req.usuario`. */
export const autenticar: RequestHandler = async (req, _res, next) => {
  const token: unknown = req.cookies[NOME_COOKIE];
  if (typeof token !== 'string' || !token) throw new HttpError(401, 'Faça login para continuar.');

  req.usuario = await authService.identificar(token);
  next();
};

/** Libera a rota somente para um papel. Use depois de `autenticar`. */
export const exigirPapel =
  (papel: Papel): RequestHandler =>
  (req, _res, next) => {
    if (req.usuario.papel !== papel) throw new HttpError(403, 'Você não tem permissão para esta ação.');
    next();
  };
