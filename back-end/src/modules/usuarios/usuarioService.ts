import { gerarHash } from '../../config/senha.ts';
import HttpError from '../../errors/HttpError.ts';
import type { Paginacao } from '../../validation/paginacao.ts';
import type { UsuarioAutenticado } from '../auth/usuarioAutenticado.ts';
import usuarioRepository from './usuarioRepository.ts';
import type { DadosAlteracaoUsuario } from './usuarioSchemas.ts';

const naoEncontrado = () => new HttpError(404, 'Usuário não encontrado.');

export const listar = (paginacao: Paginacao) => usuarioRepository.listar(paginacao);

/** Contas de outras pessoas respondem 404, para não revelar que existem. */
function exigirAcesso(usuario: UsuarioAutenticado, id: number) {
  if (usuario.id !== id && usuario.papel !== 'admin') throw naoEncontrado();
}

export async function buscarPorId(quem: UsuarioAutenticado, id: number) {
  exigirAcesso(quem, id);
  const usuario = await usuarioRepository.buscarPorId(id);
  if (!usuario) throw naoEncontrado();
  return usuario;
}

/** Nem o admin altera a conta de outra pessoa: trocar a senha ou o e-mail daria acesso a ela. */
export async function atualizar(quem: UsuarioAutenticado, id: number, { senha, ...dados }: DadosAlteracaoUsuario) {
  if (quem.id !== id) throw naoEncontrado();
  const senhaHash = senha && (await gerarHash(senha));
  if (!(await usuarioRepository.atualizar(id, { ...dados, senhaHash }))) throw naoEncontrado();
}

export async function excluir(quem: UsuarioAutenticado, id: number) {
  exigirAcesso(quem, id);
  if (!(await usuarioRepository.excluir(id))) throw naoEncontrado();
}
