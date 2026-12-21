import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import env from '../config/env.ts';
import HttpError from '../errors/HttpError.ts';

const authMiddleware: RequestHandler = (req, _res, next) => {
  const [tipo, token] = (req.headers.authorization ?? '').split(' ');
  if (tipo !== 'Bearer' || !token) throw new HttpError(401, 'Faça login para continuar.');

  try {
    const conteudo = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    if (typeof conteudo === 'string' || typeof conteudo.id !== 'number') throw new Error('Token sem usuário.');
    req.userId = conteudo.id;
  } catch {
    throw new HttpError(401, 'Sessão inválida ou expirada. Faça login novamente.');
  }
  next();
};

export default authMiddleware;
