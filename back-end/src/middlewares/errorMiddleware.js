const HttpError = require('../errors/HttpError');

const CAMPOS_UNICOS = {
  usuarios_email_unico: 'Este e-mail já está em uso.',
  usuarios_cpf_unico: 'Este CPF já está em uso.',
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

function traduzir(err) {
  if (err instanceof HttpError) return err;
  if (err.type === 'entity.parse.failed') return new HttpError(400, 'O corpo da requisição não é um JSON válido.');
  if (err.type === 'entity.too.large') return new HttpError(413, 'O corpo da requisição é grande demais.');
  if (err.code === '23505') return new HttpError(409, CAMPOS_UNICOS[err.constraint] ?? 'Este registro já existe.');
  if (CODIGOS_DADO_INVALIDO.has(err.code)) return new HttpError(400, 'Há dados inválidos na requisição.');
  return null;
}

// O Express identifica o tratador de erros pelos quatro parâmetros.
// eslint-disable-next-line no-unused-vars
function errorMiddleware(err, req, res, next) {
  const esperado = traduzir(err);
  if (esperado) return res.status(esperado.status).json({ message: esperado.message });

  // O detalhe fica só no log: pode revelar a estrutura do banco.
  console.error(`Erro em ${req.method} ${req.path}:`, err);
  res.status(500).json({ message: 'Erro interno. Tente novamente mais tarde.' });
}

module.exports = errorMiddleware;
