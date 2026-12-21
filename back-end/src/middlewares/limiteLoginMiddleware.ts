import { rateLimit } from 'express-rate-limit';
import HttpError from '../errors/HttpError.ts';

export const MAXIMO_DE_FALHAS = 10;
const JANELA_MS = 15 * 60 * 1000;

/**
 * Bloqueia o endereço IP que errar a senha muitas vezes seguidas.
 * A contagem fica na memória: com mais de uma instância da API, cada uma conta a sua.
 */
export const limitarLogin = rateLimit({
  windowMs: JANELA_MS,
  limit: MAXIMO_DE_FALHAS,
  // Somente credenciais erradas contam; entrar várias vezes não bloqueia ninguém.
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 401,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, _res, next) => next(new HttpError(429, 'Muitas tentativas de login. Aguarde e tente novamente.')),
});
