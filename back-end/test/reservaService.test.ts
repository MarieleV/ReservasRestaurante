import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UsuarioAutenticado } from '../src/modules/auth/usuarioAutenticado.ts';
import { CAPACIDADE_POR_HORARIO } from '../src/modules/reservas/reservaRegras.ts';
import reservaRepository, { type Reserva } from '../src/modules/reservas/reservaRepository.ts';
import * as reservaService from '../src/modules/reservas/reservaService.ts';

// As regras são testadas sem HTTP e sem banco.
vi.mock('../src/modules/reservas/reservaRepository.ts', { spy: true });
vi.mock('../src/config/transacao.ts', () => ({
  // Cada transação recebe uma conexão diferente, para os testes saberem qual foi usada.
  emTransacao: (operacao: (conexao: unknown) => unknown) => operacao({ transacao: Symbol() }),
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
  vi.mocked(reservaRepository.registrarEvento).mockResolvedValue();
});

describe('criar reserva', () => {
  it('grava a reserva no nome do cliente do usuário logado', async () => {
    await expect(reservaService.criar(CLIENTE, RESERVA)).resolves.toBe(1);
    expect(reservaRepository.criar).toHaveBeenCalledWith({ clienteId: 7, ...RESERVA }, expect.anything());
  });

  it('registra a criação no histórico, na mesma transação', async () => {
    await reservaService.criar(CLIENTE, RESERVA);
    const [, conexaoDaReserva] = vi.mocked(reservaRepository.criar).mock.calls[0];
    expect(reservaRepository.registrarEvento).toHaveBeenCalledExactlyOnceWith(
      { reservaId: 1, statusAnterior: null, statusNovo: 'pendente', autor: 'cliente' },
      conexaoDaReserva,
    );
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

  it('registra a mudança de status com quem a fez', async () => {
    await alterar({ status: 'confirmada' });
    expect(reservaRepository.registrarEvento).toHaveBeenCalledExactlyOnceWith(
      { reservaId: 9, statusAnterior: 'pendente', statusNovo: 'confirmada', autor: 'admin' },
      expect.anything(),
    );
  });

  it('não registra evento quando o status não muda', async () => {
    await alterar({ numeroPessoas: 3, status: 'pendente' });
    expect(reservaRepository.salvar).toHaveBeenCalled();
    expect(reservaRepository.registrarEvento).not.toHaveBeenCalled();
  });

  it('recusa transição inválida sem gravar nada', async () => {
    vi.mocked(reservaRepository.buscarParaAlterar).mockResolvedValue({ ...GRAVADA, status: 'cancelada' });
    await expect(alterar({ status: 'pendente' })).rejects.toMatchObject({ status: 409 });
    await expect(alterar({ observacoes: 'Volto amanhã' })).rejects.toMatchObject({ status: 409 });
    expect(reservaRepository.salvar).not.toHaveBeenCalled();
    expect(reservaRepository.registrarEvento).not.toHaveBeenCalled();
  });
});

it('cancelar muda o status em vez de apagar a reserva', async () => {
  await reservaService.cancelar(CLIENTE, 9);
  expect(reservaRepository.salvar).toHaveBeenCalledWith({ ...GRAVADA, status: 'cancelada' }, expect.anything());
  expect(reservaRepository.registrarEvento).toHaveBeenCalledExactlyOnceWith(
    { reservaId: 9, statusAnterior: 'pendente', statusNovo: 'cancelada', autor: 'cliente' },
    expect.anything(),
  );
});

it('responde 404 ao alterar ou cancelar uma reserva inexistente', async () => {
  vi.mocked(reservaRepository.buscarParaAlterar).mockResolvedValue(undefined);
  await expect(reservaService.atualizar(ADMIN, 9, { status: 'cancelada' })).rejects.toMatchObject({ status: 404 });
  await expect(reservaService.cancelar(ADMIN, 9)).rejects.toMatchObject({ status: 404 });
});
