import type { CookieOptions, Response } from 'express';
import env from '../../config/env.ts';
import { DURACAO_SESSAO_S } from './authService.ts';

export const NOME_COOKIE = 'sessao';

const OPCOES: CookieOptions = {
  httpOnly: true, // o JavaScript da página não consegue ler
  secure: env.cookieSecure, // só trafega por HTTPS
  sameSite: 'strict', // não acompanha requisições vindas de outros sites
  path: '/api',
};

export const gravarSessao = (res: Response, token: string) =>
  res.cookie(NOME_COOKIE, token, { ...OPCOES, maxAge: DURACAO_SESSAO_S * 1000 });

export const apagarSessao = (res: Response) => res.clearCookie(NOME_COOKIE, OPCOES);
