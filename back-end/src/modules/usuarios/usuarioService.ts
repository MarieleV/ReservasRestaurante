import bcrypt from 'bcrypt';
import HttpError from '../../errors/HttpError.ts';
import usuarioRepository from './usuarioRepository.ts';
import type { DadosAlteracaoUsuario, DadosNovoUsuario } from './usuarioSchemas.ts';

const CUSTO_HASH = 10;

const naoEncontrado = () => new HttpError(404, 'Usuário não encontrado.');

export async function criar({ senha, ...dados }: DadosNovoUsuario) {
  return usuarioRepository.criar({ ...dados, senhaHash: await bcrypt.hash(senha, CUSTO_HASH) });
}

export const listar = () => usuarioRepository.listarTodos();

export async function buscarPorId(id: number) {
  const usuario = await usuarioRepository.buscarPorId(id);
  if (!usuario) throw naoEncontrado();
  return usuario;
}

export async function atualizar(id: number, { senha, ...dados }: DadosAlteracaoUsuario) {
  const senhaHash = senha && (await bcrypt.hash(senha, CUSTO_HASH));
  if (!(await usuarioRepository.atualizar(id, { ...dados, senhaHash }))) throw naoEncontrado();
}

export async function excluir(id: number) {
  if (!(await usuarioRepository.excluir(id))) throw naoEncontrado();
}
