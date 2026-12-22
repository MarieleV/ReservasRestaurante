import { gerarHash } from '../../config/senha.ts';
import { emTransacao } from '../../config/transacao.ts';
import HttpError from '../../errors/HttpError.ts';
import type { Paginacao } from '../../validation/paginacao.ts';
import type { UsuarioAutenticado } from '../auth/usuarioAutenticado.ts';
import usuarioRepository from '../usuarios/usuarioRepository.ts';
import clienteRepository from './clienteRepository.ts';
import type { DadosNovoCliente } from './clienteSchemas.ts';

export async function criar({ senha, ...dados }: DadosNovoCliente) {
  // Fora da transação: o cálculo é lento e seguraria uma conexão do banco.
  const senhaHash = await gerarHash(senha);
  return emTransacao(async (conexao) => {
    const usuarioId = await usuarioRepository.criar({ ...dados, senhaHash }, conexao);
    return clienteRepository.criar(usuarioId, conexao);
  });
}

export const listar = (paginacao: Paginacao) => clienteRepository.listar(paginacao);

export async function excluir(quem: UsuarioAutenticado, id: number) {
  const podeExcluir = quem.papel === 'admin' || quem.clienteId === id;
  if (!podeExcluir || !(await clienteRepository.excluir(id))) throw new HttpError(404, 'Cliente não encontrado.');
}
