import { type Conexao, emTransacao } from '../../config/transacao.ts';
import HttpError from '../../errors/HttpError.ts';
import type { UsuarioAutenticado } from '../auth/usuarioAutenticado.ts';
import { CAPACIDADE_POR_HORARIO, exigirHorarioDeAtendimento } from './reservaRegras.ts';
import reservaRepository, { type Alcance, type Reserva } from './reservaRepository.ts';
import type { DadosAlteracaoReserva, DadosNovaReserva } from './reservaSchemas.ts';

const naoEncontrada = () => new HttpError(404, 'Reserva não encontrada.');

const alcanceDe = (quem: UsuarioAutenticado): Alcance =>
  quem.papel === 'admin' ? 'todas' : { clienteId: quem.clienteId };

/**
 * Regras comuns à criação e à edição. Na edição, `id` evita contar a própria reserva.
 * A regra de uma reserva por dia fica no índice `reservas_uma_ativa_por_dia`, no banco.
 */
async function exigirReservaPermitida(reserva: Pick<Reserva, 'dataHora'> & { id?: number }, conexao: Conexao) {
  exigirHorarioDeAtendimento(reserva.dataHora);

  // A ordem importa: a contagem só é confiável depois de obter o bloqueio. Ver docs/adr/0001.
  await reservaRepository.bloquearHorario(reserva.dataHora, conexao);
  if ((await reservaRepository.contarAtivasNoHorario(reserva, conexao)) >= CAPACIDADE_POR_HORARIO) {
    throw new HttpError(409, 'Este horário está lotado. Escolha outro horário.');
  }
}

export async function criar(quem: UsuarioAutenticado, dados: DadosNovaReserva) {
  if (quem.papel !== 'cliente') throw new HttpError(403, 'Somente clientes podem fazer reservas.');

  const reserva = { ...dados, clienteId: quem.clienteId };
  return emTransacao(async (conexao) => {
    await exigirReservaPermitida(reserva, conexao);
    return reservaRepository.criar(reserva, conexao);
  });
}

export const listar = (quem: UsuarioAutenticado) => reservaRepository.listar(alcanceDe(quem));

/** Cancelar ou mudar só as observações é sempre possível, mesmo depois da data da reserva. */
function precisaConferirRegras(atual: Reserva, nova: Reserva) {
  if (nova.status === 'cancelada') return false;
  return (
    atual.status === 'cancelada' ||
    atual.numeroPessoas !== nova.numeroPessoas ||
    atual.dataHora.getTime() !== nova.dataHora.getTime()
  );
}

export async function atualizar(quem: UsuarioAutenticado, id: number, dados: DadosAlteracaoReserva) {
  // O cliente pode desistir da reserva, mas quem confirma é o restaurante.
  if (quem.papel === 'cliente' && dados.status !== undefined && dados.status !== 'cancelada') {
    throw new HttpError(403, 'Somente o restaurante pode alterar a reserva para este status.');
  }

  await emTransacao(async (conexao) => {
    const atual = await reservaRepository.buscarParaAlterar(alcanceDe(quem), id, conexao);
    if (!atual) throw naoEncontrada();

    const nova: Reserva = {
      ...atual,
      numeroPessoas: dados.numeroPessoas ?? atual.numeroPessoas,
      dataHora: dados.dataHora ?? atual.dataHora,
      status: dados.status ?? atual.status,
      // Aqui `null` tem significado: apagar as observações.
      observacoes: dados.observacoes === undefined ? atual.observacoes : dados.observacoes,
    };
    if (precisaConferirRegras(atual, nova)) await exigirReservaPermitida(nova, conexao);
    await reservaRepository.salvar(nova, conexao);
  });
}

export async function excluir(quem: UsuarioAutenticado, id: number) {
  if (!(await reservaRepository.excluir(alcanceDe(quem), id))) throw naoEncontrada();
}
