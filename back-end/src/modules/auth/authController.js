const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const HttpError = require('../../errors/HttpError');
const Usuario = require('../usuarios/usuarioModel');

exports.login = async (req, res) => {
  const { email, senha } = req.body ?? {};
  if (typeof email !== 'string' || typeof senha !== 'string' || !email || !senha) {
    throw new HttpError(400, 'Informe e-mail e senha.');
  }

  const usuario = await Usuario.buscarCredenciais(email);
  const senhaValida = usuario && (await bcrypt.compare(senha, usuario.senhaHash));
  // A mesma mensagem nos dois casos, para não revelar quais e-mails têm conta.
  if (!senhaValida) throw new HttpError(401, 'E-mail ou senha incorretos.');

  const token = jwt.sign({ id: usuario.id }, env.jwtSecret, { expiresIn: '1h' });
  res.json({ token, userId: usuario.id });
};
