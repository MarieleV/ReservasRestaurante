import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import env from '../../config/env.ts';
import HttpError from '../../errors/HttpError.ts';
import usuarioRepository from '../usuarios/usuarioRepository.ts';
import type { DadosLogin } from './authSchemas.ts';

export async function entrar({ email, senha }: DadosLogin) {
  const usuario = await usuarioRepository.buscarCredenciais(email);
  const senhaValida = usuario && (await bcrypt.compare(senha, usuario.senhaHash));
  // A mesma mensagem nos dois casos, para não revelar quais e-mails têm conta.
  if (!usuario || !senhaValida) throw new HttpError(401, 'E-mail ou senha incorretos.');

  const token = jwt.sign({ id: usuario.id }, env.jwtSecret, { expiresIn: '1h' });
  return { token, userId: usuario.id };
}
