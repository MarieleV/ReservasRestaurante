import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UsuarioAutenticado } from '../src/modules/auth/usuarioAutenticado.ts';
import reservaRepository from '../src/modules/reservas/reservaRepository.ts';
import * as reservaService from '../src/modules/reservas/reservaService.ts';

// As regras são testadas sem HTTP e sem banco.
vi.mock('../src/modules/reservas/reservaRepository.ts');

const CLIENTE: UsuarioAutenticado = { id: 3, papel: 'cliente', clienteId: 7 };
const ADMIN: UsuarioAutenticado = { id: 1, papel: 'admin' };
const RESERVA = { numeroPessoas: 2, dataHora: new Date('2099-03-04T13:00:00-03:00') };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(reservaRepository.existeAtiva).mockResolvedValue(false);
  vi.mocked(reservaRepository.criar).mockResolvedValue(1);
});

describe('criar reserva', () => {
  it('grava a reserva no nome do cliente do usuário logado', async () => {
    await expect(reservaService.criar(CLIENTE, RESERVA)).resolves.toBe(1);
    expect(reservaRepository.criar).toHaveBeenCalledWith({ clienteId: 7, ...RESERVA });
  });

  it('recusa quem não é cliente', async () => {
    await expect(reservaService.criar(ADMIN, RESERVA)).rejects.toMatchObject({ status: 403 });
    expect(reservaRepository.criar).not.toHaveBeenCalled();
  });

  it('recusa reserva repetida', async () => {
    vi.mocked(reservaRepository.existeAtiva).mockResolvedValue(true);
    await expect(reservaService.criar(CLIENTE, RESERVA)).rejects.toMatchObject({ status: 409 });
    expect(reservaRepository.criar).not.toHaveBeenCalled();
  });
});

it('responde 404 ao alterar ou excluir uma reserva inexistente', async () => {
  vi.mocked(reservaRepository.atualizar).mockResolvedValue(false);
  vi.mocked(reservaRepository.excluir).mockResolvedValue(false);
  await expect(reservaService.atualizar(ADMIN, 9, { status: 'cancelada' })).rejects.toMatchObject({ status: 404 });
  await expect(reservaService.excluir(ADMIN, 9)).rejects.toMatchObject({ status: 404 });
});
