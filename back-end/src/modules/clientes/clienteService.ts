import HttpError from '../../errors/HttpError.ts';
import type { UsuarioAutenticado } from '../auth/usuarioAutenticado.ts';
import * as usuarioService from '../usuarios/usuarioService.ts';
import clienteRepository from './clienteRepository.ts';
import type { DadosNovoCliente } from './clienteSchemas.ts';

export async function criar(dados: DadosNovoCliente) {
  const usuarioId = await usuarioService.criar(dados);
  return clienteRepository.criar(usuarioId);
}

export const listar = () => clienteRepository.listarTodos();

export async function excluir(quem: UsuarioAutenticado, id: number) {
  const podeExcluir = quem.papel === 'admin' || quem.clienteId === id;
  if (!podeExcluir || !(await clienteRepository.excluir(id))) throw new HttpError(404, 'Cliente não encontrado.');
}
