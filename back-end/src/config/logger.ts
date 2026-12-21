import { type DestinationStream, pino } from 'pino';
import env from './env.ts';

const SENSIVEIS = ['senha', 'senhaHash', 'senha_hash', 'cpf', 'token', 'authorization', 'cookie', '["set-cookie"]'];

/** Oculta cada campo na raiz do registro e até dois níveis abaixo dela. */
const CAMINHOS_OCULTOS = SENSIVEIS.flatMap((campo) => {
  const filho = campo.startsWith('[') ? campo : `.${campo}`;
  return [campo, `*${filho}`, `*.*${filho}`];
});

// O PostgreSQL inclui nestes campos os valores da linha recusada.
const DETALHES_DO_BANCO = ['err.detail', 'err.where'];

export const criarLogger = (nivel: string, destino?: DestinationStream) =>
  pino(
    {
      level: nivel,
      base: undefined,
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (label) => ({ level: label }) },
      redact: { paths: [...CAMINHOS_OCULTOS, ...DETALHES_DO_BANCO], censor: '[oculto]' },
    },
    destino,
  );

export default criarLogger(env.logLevel);
