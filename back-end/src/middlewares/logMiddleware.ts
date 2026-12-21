import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';

interface RequisicaoRegistrada {
  id: string;
  method: string;
  url: string;
}

/** Registra cada resposta e devolve o identificador da requisição no cabeçalho `X-Request-Id`. */
export const criarLogMiddleware = (logger: Logger) =>
  pinoHttp<IncomingMessage, ServerResponse>({
    logger,
    genReqId: (_req, res) => {
      const id = randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    // Cabeçalhos, corpo e parâmetros da URL ficam de fora: podem ter dados pessoais.
    serializers: {
      req: ({ id, method, url }: RequisicaoRegistrada) => ({ id, method, url: url.split('?')[0] }),
      res: ({ statusCode }: { statusCode: number }) => ({ statusCode }),
    },
    customLogLevel: (_req, res, err) => {
      if (err || res.statusCode >= 500) return 'error';
      return res.statusCode >= 400 ? 'warn' : 'info';
    },
    customSuccessMessage: () => 'Requisição concluída',
    customErrorMessage: () => 'Requisição com falha',
    // A verificação de saúde é chamada o tempo todo; as falhas dela são registradas no controller.
    autoLogging: { ignore: (req) => req.url?.split('?')[0] === '/api/health' },
  });
