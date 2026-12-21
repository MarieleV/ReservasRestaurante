import bcrypt from 'bcrypt';
import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import env from '../../config/env.ts';
import HttpError from '../../errors/HttpError.ts';
import Usuario from '../usuarios/usuarioModel.ts';

export const login: RequestHandler = async (req, res) => {
  const { email, senha } = (req.body ?? {}) as Record<string, unknown>;
  if (typeof email !== 'string' || typeof senha !== 'string' || !email || !senha) {
    throw new HttpError(400, 'Informe e-mail e senha.');
  }

  const usuario = await Usuario.buscarCredenciais(email);
  const senhaValida = usuario && (await bcrypt.compare(senha, usuario.senhaHash));
  // A mesma mensagem nos dois casos, para não revelar quais e-mails têm conta.
  if (!usuario || !senhaValida) throw new HttpError(401, 'E-mail ou senha incorretos.');

  const token = jwt.sign({ id: usuario.id }, env.jwtSecret, { expiresIn: '1h' });
  res.json({ token, userId: usuario.id });
};
