import fs from 'node:fs';
import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const TAMANHO_MINIMO_SEGREDO = 32;
const NIVEIS_DE_LOG = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'];

/** Lê e valida a configuração. Sem um valor obrigatório, a aplicação não inicia. */
function carregarEnv(env: NodeJS.ProcessEnv) {
  const erros: string[] = [];
  const logLevel = env.LOG_LEVEL || 'info';

  if (!env.DATABASE_URL) erros.push('DATABASE_URL não foi definida.');
  if (!env.JWT_SECRET || env.JWT_SECRET.length < TAMANHO_MINIMO_SEGREDO) {
    erros.push(`JWT_SECRET precisa ter pelo menos ${TAMANHO_MINIMO_SEGREDO} caracteres.`);
  }
  if (!NIVEIS_DE_LOG.includes(logLevel)) erros.push(`LOG_LEVEL precisa ser um destes: ${NIVEIS_DE_LOG.join(', ')}.`);
  if (!env.DATABASE_URL || !env.JWT_SECRET || erros.length > 0) {
    throw new Error(`Configuração inválida. Confira o arquivo .env:\n- ${erros.join('\n- ')}`);
  }

  return {
    port: Number(env.PORT) || 3000,
    logLevel,
    jwtSecret: env.JWT_SECRET,
    database: {
      connectionString: env.DATABASE_URL,
      ssl: env.DATABASE_SSL === 'true' && {
        rejectUnauthorized: true,
        ca: env.DATABASE_SSL_CA ? fs.readFileSync(env.DATABASE_SSL_CA, 'utf8') : undefined,
      },
    },
  };
}

export default carregarEnv(process.env);
