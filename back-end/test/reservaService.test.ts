import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UsuarioAutenticado } from '../src/modules/auth/usuarioAutenticado.ts';
import { CAPACIDADE_POR_HORARIO } from '../src/modules/reservas/reservaRegras.ts';
import reservaRepository, { type Reserva } from '../src/modules/reservas/reservaRepository.ts';
import * as reservaService from '../src/modules/reservas/reservaService.ts';

// As regras são testadas sem HTTP e sem banco.
vi.mock('../src/modules/reservas/reservaRepository.ts', { spy: true });
vi.mock('../src/config/transacao.ts', () => ({
  emTransacao: (operacao: (conexao: unknown) => unknown) => operacao({}),
}));

const CLIENTE: UsuarioAutenticado = { id: 3, papel: 'cliente', clienteId: 7 };
const ADMIN: UsuarioAutenticado = { id: 1, papel: 'admin' };
const RESERVA = { numeroPessoas: 2, dataHora: new Date('2099-03-04T13:00:00-03:00'), observacoes: null };
const GRAVADA: Reserva = { ...RESERVA, id: 9, clienteId: 7, status: 'pendente' };
const PASSADA = { ...GRAVADA, dataHora: new Date('2020-03-04T13:00:00-03:00') };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(reservaRepository.bloquearHorario).mockResolvedValue();
  vi.mocked(reservaRepository.contarAtivasNoHorario).mockResolvedValue(CAPACIDADE_POR_HORARIO - 1);
  vi.mocked(reservaRepository.buscarParaAlterar).mockResolvedValue(GRAVADA);
  vi.mocked(reservaRepository.salvar).mockResolvedValue();
  vi.mocked(reservaRepository.criar).mockResolvedValue(1);
});

describe('criar reserva', () => {
  it('grava a reserva no nome do cliente do usuário logado', async () => {
    await expect(reservaService.criar(CLIENTE, RESERVA)).resolves.toBe(1);
    expect(reservaRepository.criar).toHaveBeenCalledWith({ clienteId: 7, ...RESERVA }, expect.anything());
  });

  it('recusa quem não é cliente', async () => {
    await expect(reservaService.criar(ADMIN, RESERVA)).rejects.toMatchObject({ status: 403 });
    expect(reservaRepository.criar).not.toHaveBeenCalled();
  });

  it('bloqueia o horário antes de contar as vagas', async () => {
    await reservaService.criar(CLIENTE, RESERVA);
    const ordem = (metodo: 'bloquearHorario' | 'contarAtivasNoHorario' | 'criar') =>
      vi.mocked(reservaRepository[metodo]).mock.invocationCallOrder[0];
    expect(ordem('bloquearHorario')).toBeLessThan(ordem('contarAtivasNoHorario'));
    expect(ordem('contarAtivasNoHorario')).toBeLessThan(ordem('criar'));
  });

  it('recusa horário lotado', async () => {
    vi.mocked(reservaRepository.contarAtivasNoHorario).mockResolvedValue(CAPACIDADE_POR_HORARIO);
    await expect(reservaService.criar(CLIENTE, RESERVA)).rejects.toMatchObject({ status: 409 });
    expect(reservaRepository.criar).not.toHaveBeenCalled();
  });
});

describe('alterar reserva', () => {
  const alterar = (dados: Parameters<typeof reservaService.atualizar>[2]) => reservaService.atualizar(ADMIN, 9, dados);

  it('aplica as mesmas regras da criação', async () => {
    await expect(alterar({ dataHora: PASSADA.dataHora })).rejects.toMatchObject({ status: 400 });
    await expect(alterar({ dataHora: new Date('2099-03-04T16:00:00-03:00') })).rejects.toMatchObject({ status: 400 });
    vi.mocked(reservaRepository.contarAtivasNoHorario).mockResolvedValue(CAPACIDADE_POR_HORARIO);
    await expect(alterar({ numeroPessoas: 3 })).rejects.toMatchObject({ status: 409 });
    expect(reservaRepository.salvar).not.toHaveBeenCalled();
  });

  it('permite cancelar e anotar depois da data, mas não mudar o número de pessoas', async () => {
    vi.mocked(reservaRepository.buscarParaAlterar).mockResolvedValue(PASSADA);
    await expect(alterar({ status: 'cancelada' })).resolves.toBeUndefined();
    await expect(alterar({ observacoes: 'Não compareceu' })).resolves.toBeUndefined();
    await expect(alterar({ numeroPessoas: 3 })).rejects.toMatchObject({ status: 400 });
  });

  it('confere as regras ao reativar uma reserva cancelada', async () => {
    vi.mocked(reservaRepository.buscarParaAlterar).mockResolvedValue({ ...GRAVADA, status: 'cancelada' });
    vi.mocked(reservaRepository.contarAtivasNoHorario).mockResolvedValue(CAPACIDADE_POR_HORARIO);
    await expect(alterar({ status: 'pendente' })).rejects.toMatchObject({ status: 409 });
  });
});

it('responde 404 ao alterar ou excluir uma reserva inexistente', async () => {
  vi.mocked(reservaRepository.buscarParaAlterar).mockResolvedValue(undefined);
  vi.mocked(reservaRepository.excluir).mockResolvedValue(false);
  await expect(reservaService.atualizar(ADMIN, 9, { status: 'cancelada' })).rejects.toMatchObject({ status: 404 });
  await expect(reservaService.excluir(ADMIN, 9)).rejects.toMatchObject({ status: 404 });
});
