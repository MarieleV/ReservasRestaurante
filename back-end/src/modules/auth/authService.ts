import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import env from '../../config/env.ts';
import HttpError from '../../errors/HttpError.ts';
import usuarioRepository from '../usuarios/usuarioRepository.ts';
import { CUSTO_HASH } from '../usuarios/usuarioService.ts';
import * as authRepository from './authRepository.ts';
import type { DadosLogin } from './authSchemas.ts';
import type { UsuarioAutenticado } from './usuarioAutenticado.ts';

export const DURACAO_SESSAO_S = 60 * 60;

/** Comparado quando o e-mail não existe, para a resposta demorar o mesmo que a de uma senha errada. */
const HASH_FICTICIO = bcrypt.hashSync(randomUUID(), CUSTO_HASH);

const sessaoInvalida = () => new HttpError(401, 'Sessão inválida ou expirada. Faça login novamente.');

/** Consulta o banco a cada requisição, para que perder o papel ou a conta tenha efeito imediato. */
async function carregarUsuario(id: number): Promise<UsuarioAutenticado> {
  const perfis = await authRepository.buscarPerfis(id);
  if (!perfis) throw sessaoInvalida();

  if (perfis.administrador) return { id, papel: 'admin' };
  if (perfis.clienteId !== null) return { id, papel: 'cliente', clienteId: perfis.clienteId };
  throw new HttpError(403, 'Sua conta não tem um perfil de acesso.');
}

function lerUsuarioId(token: string): number {
  try {
    const conteudo = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    if (typeof conteudo !== 'string' && typeof conteudo.id === 'number') return conteudo.id;
  } catch {
    // Assinatura inválida ou token vencido: a resposta é a mesma.
  }
  throw sessaoInvalida();
}

/** Descobre quem é o dono do token. */
export const identificar = async (token: string) => carregarUsuario(lerUsuarioId(token));

/** Dados que a interface precisa para saber quem está conectado. */
export async function descreverConta({ id, papel }: UsuarioAutenticado) {
  const usuario = await usuarioRepository.buscarPorId(id);
  if (!usuario) throw sessaoInvalida();
  return { id, nome: usuario.nome, email: usuario.email, papel };
}

export async function entrar({ email, senha }: DadosLogin) {
  const credenciais = await usuarioRepository.buscarCredenciais(email);
  const senhaValida = await bcrypt.compare(senha, credenciais?.senhaHash ?? HASH_FICTICIO);
  // A mesma mensagem nos dois casos, para não revelar quais e-mails têm conta.
  if (!credenciais || !senhaValida) throw new HttpError(401, 'E-mail ou senha incorretos.');

  const conta = await descreverConta(await carregarUsuario(credenciais.id));
  const token = jwt.sign({ id: conta.id }, env.jwtSecret, { expiresIn: DURACAO_SESSAO_S });
  return { token, conta };
}
