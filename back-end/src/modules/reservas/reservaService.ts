import { type Conexao, emTransacao } from '../../config/transacao.ts';
import HttpError from '../../errors/HttpError.ts';
import type { UsuarioAutenticado } from '../auth/usuarioAutenticado.ts';
import {
  CAPACIDADE_POR_HORARIO,
  exigirHorarioDeAtendimento,
  exigirTransicaoValida,
  HORARIOS,
  motivoDaRecusa,
} from './reservaRegras.ts';
import reservaRepository, { type Alcance, type Reserva } from './reservaRepository.ts';
import type { DadosAlteracaoReserva, DadosNovaReserva, FiltroReservas } from './reservaSchemas.ts';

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
    const mensagem = 'Este horário está lotado. Escolha outro horário.';
    throw new HttpError(409, mensagem, [{ campo: 'dataHora', mensagem }]);
  }
}

export async function criar(quem: UsuarioAutenticado, dados: DadosNovaReserva) {
  if (quem.papel !== 'cliente') throw new HttpError(403, 'Somente clientes podem fazer reservas.');

  const reserva = { ...dados, clienteId: quem.clienteId };
  return emTransacao(async (conexao) => {
    await exigirReservaPermitida(reserva, conexao);
    const reservaId = await reservaRepository.criar(reserva, conexao);
    await reservaRepository.registrarEvento(
      { reservaId, statusAnterior: null, statusNovo: 'pendente', autor: quem.papel },
      conexao,
    );
    return reservaId;
  });
}

export const listar = (quem: UsuarioAutenticado, filtro: FiltroReservas) =>
  reservaRepository.listar(alcanceDe(quem), filtro);

/**
 * Vagas de cada horário em que ainda dá para reservar no dia. Usa as mesmas regras da criação,
 * então horários que já passaram e fins de semana não aparecem.
 */
export async function disponibilidade(data: string, agora = new Date()) {
  const ocupacao = await reservaRepository.contarAtivasPorHorario(data, HORARIOS);
  const horarios = ocupacao
    .filter(({ dataHora }) => motivoDaRecusa(dataHora, agora) === null)
    .map(({ horario, dataHora, ocupadas }) => ({
      horario,
      dataHora,
      vagas: Math.max(CAPACIDADE_POR_HORARIO - ocupadas, 0),
    }));
  return { data, horarios };
}

/** Cancelar ou mudar só as observações é sempre possível, mesmo depois da data da reserva. */
function precisaConferirRegras(atual: Reserva, nova: Reserva) {
  if (nova.status === 'cancelada') return false;
  return atual.numeroPessoas !== nova.numeroPessoas || atual.dataHora.getTime() !== nova.dataHora.getTime();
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
    exigirTransicaoValida(atual.status, nova.status);
    if (precisaConferirRegras(atual, nova)) await exigirReservaPermitida(nova, conexao);
    await reservaRepository.salvar(nova, conexao);
    if (nova.status !== atual.status) {
      await reservaRepository.registrarEvento(
        { reservaId: id, statusAnterior: atual.status, statusNovo: nova.status, autor: quem.papel },
        conexao,
      );
    }
  });
}

/** A reserva não é apagada: fica cancelada, para o histórico mostrar a desistência. */
export const cancelar = (quem: UsuarioAutenticado, id: number) => atualizar(quem, id, { status: 'cancelada' });
