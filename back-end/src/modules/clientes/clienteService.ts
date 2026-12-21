import HttpError from '../../errors/HttpError.ts';
import * as usuarioService from '../usuarios/usuarioService.ts';
import clienteRepository from './clienteRepository.ts';
import type { DadosNovoCliente } from './clienteSchemas.ts';

export async function criar(dados: DadosNovoCliente) {
  const usuarioId = await usuarioService.criar(dados);
  return clienteRepository.criar(usuarioId);
}

export const listar = () => clienteRepository.listarTodos();

export async function excluir(id: number) {
  if (!(await clienteRepository.excluir(id))) throw new HttpError(404, 'Cliente não encontrado.');
}
