import type { ErrorRequestHandler } from 'express';
import HttpError, { type CampoInvalido } from '../errors/HttpError.ts';

/** Cada índice único, com o campo que o repetiu: a interface mostra o motivo ao lado dele. */
const REGISTROS_UNICOS: Record<string, CampoInvalido> = {
  usuarios_email_unico: { campo: 'email', mensagem: 'Este e-mail já está em uso.' },
  usuarios_cpf_unico: { campo: 'cpf', mensagem: 'Este CPF já está em uso.' },
  reservas_uma_ativa_por_dia: {
    campo: 'dataHora',
    mensagem: 'Já existe uma reserva ativa neste dia. Altere a reserva existente ou escolha outra data.',
  },
};

// Códigos do PostgreSQL causados por dados enviados de forma incorreta.
const CODIGOS_DADO_INVALIDO = new Set([
  '22001', // texto maior que a coluna
  '22003', // número fora do intervalo
  '22007', // data em formato inválido
  '22008', // data fora do intervalo
  '22P02', // tipo inválido, como texto no lugar de número
  '23502', // campo obrigatório ausente
  '23514', // regra CHECK violada
]);

/** Campos que o Express e o PostgreSQL acrescentam aos erros. */
interface ErroExterno {
  type?: string;
  code?: string;
  constraint?: string;
}

function traduzir(erro: unknown): HttpError | null {
  if (erro instanceof HttpError) return erro;
  if (typeof erro !== 'object' || erro === null) return null;

  const err: ErroExterno = erro;
  if (err.type === 'entity.parse.failed') return new HttpError(400, 'O corpo da requisição não é um JSON válido.');
  if (err.type === 'entity.too.large') return new HttpError(413, 'O corpo da requisição é grande demais.');
  if (err.code === '23505') {
    const repetido = REGISTROS_UNICOS[err.constraint ?? ''];
    return repetido
      ? new HttpError(409, repetido.mensagem, [repetido])
      : new HttpError(409, 'Este registro já existe.');
  }
  if (err.code && CODIGOS_DADO_INVALIDO.has(err.code)) return new HttpError(400, 'Há dados inválidos na requisição.');
  return null;
}

// O Express identifica o tratador de erros pelos quatro parâmetros.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const errorMiddleware: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  const esperado = traduzir(err);
  if (esperado) {
    res.status(esperado.status).json({ message: esperado.message, campos: esperado.campos });
    return;
  }

  // O logMiddleware registra este erro. O detalhe fica só no log: pode revelar a estrutura do banco.
  res.err = err instanceof Error ? err : new Error(String(err));
  res.status(500).json({ message: 'Erro interno. Tente novamente mais tarde.' });
};

export default errorMiddleware;
