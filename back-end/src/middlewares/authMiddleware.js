const jwt = require('jsonwebtoken');
const env = require('../config/env');
const HttpError = require('../errors/HttpError');

function authMiddleware(req, res, next) {
  const [tipo, token] = (req.headers.authorization ?? '').split(' ');
  if (tipo !== 'Bearer' || !token) throw new HttpError(401, 'Faça login para continuar.');

  try {
    req.userId = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] }).id;
  } catch {
    throw new HttpError(401, 'Sessão inválida ou expirada. Faça login novamente.');
  }
  next();
}

module.exports = authMiddleware;
