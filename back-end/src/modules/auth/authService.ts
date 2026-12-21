import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import env from '../../config/env.ts';
import HttpError from '../../errors/HttpError.ts';
import usuarioRepository from '../usuarios/usuarioRepository.ts';
import * as authRepository from './authRepository.ts';
import type { DadosLogin } from './authSchemas.ts';
import type { UsuarioAutenticado } from './usuarioAutenticado.ts';

export async function entrar({ email, senha }: DadosLogin) {
  const usuario = await usuarioRepository.buscarCredenciais(email);
  const senhaValida = usuario && (await bcrypt.compare(senha, usuario.senhaHash));
  // A mesma mensagem nos dois casos, para não revelar quais e-mails têm conta.
  if (!usuario || !senhaValida) throw new HttpError(401, 'E-mail ou senha incorretos.');

  const token = jwt.sign({ id: usuario.id }, env.jwtSecret, { expiresIn: '1h' });
  return { token, userId: usuario.id };
}

const sessaoInvalida = () => new HttpError(401, 'Sessão inválida ou expirada. Faça login novamente.');

function lerUsuarioId(token: string): number {
  try {
    const conteudo = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    if (typeof conteudo !== 'string' && typeof conteudo.id === 'number') return conteudo.id;
  } catch {
    // Assinatura inválida ou token vencido: a resposta é a mesma.
  }
  throw sessaoInvalida();
}

/** Consulta o banco a cada requisição, para que perder o papel ou a conta tenha efeito imediato. */
export async function identificar(token: string): Promise<UsuarioAutenticado> {
  const id = lerUsuarioId(token);
  const perfis = await authRepository.buscarPerfis(id);
  if (!perfis) throw sessaoInvalida();

  if (perfis.administrador) return { id, papel: 'admin' };
  if (perfis.clienteId !== null) return { id, papel: 'cliente', clienteId: perfis.clienteId };
  throw new HttpError(403, 'Sua conta não tem um perfil de acesso.');
}
