import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exigirHorarioDeAtendimento, exigirTransicaoValida, HORARIOS } from '../src/modules/reservas/reservaRegras.ts';
import { STATUS_RESERVA } from '../src/modules/reservas/reservaRepository.ts';

const AGORA = new Date('2027-03-01T10:00:00-03:00'); // segunda-feira
const conferir = (dataHora: string, agora = AGORA) => exigirHorarioDeAtendimento(new Date(dataHora), agora);

const fusoOriginal = process.env.TZ;
afterAll(() => {
  if (fusoOriginal === undefined) delete process.env.TZ;
  else process.env.TZ = fusoOriginal;
});

// Tóquio está 12 horas à frente: se o código usasse o fuso do servidor, quase tudo falharia.
describe.each(['UTC', 'America/Sao_Paulo', 'Asia/Tokyo'])('com o servidor em %s', (fuso) => {
  beforeAll(() => {
    process.env.TZ = fuso;
  });

  it('está mesmo usando este fuso', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(fuso);
  });

  it.each(HORARIOS)('aceita %s em um dia de semana', (horario) => {
    expect(() => conferir(`2027-03-03T${horario}:00-03:00`)).not.toThrow();
  });

  it.each(['00:00', '11:30', '11:59', '12:15', '14:31', '15:00', '18:30', '22:01', '22:30'])('recusa %s', (horario) => {
    expect(() => conferir(`2027-03-03T${horario}:00-03:00`)).toThrow('Escolha um horário');
  });

  it.each([
    ['segunda às 12:00', '2027-03-08T12:00:00-03:00', true],
    ['sexta às 22:00, já sábado em UTC', '2027-03-05T22:00:00-03:00', true],
    ['sábado', '2027-03-06T12:00:00-03:00', false],
    ['domingo às 22:00, já segunda em UTC', '2027-03-07T22:00:00-03:00', false],
  ])('%s', (_, dataHora, aceita) => {
    const verificacao = expect(() => conferir(dataHora));
    if (aceita) verificacao.not.toThrow();
    else verificacao.toThrow('segunda a sexta');
  });

  it('entende o mesmo instante escrito em outro fuso', () => {
    expect(() => conferir('2027-03-03T15:00:00Z')).not.toThrow(); // 12:00 no restaurante
    expect(() => conferir('2027-03-03T12:00:00Z')).toThrow('Escolha um horário'); // 09:00 no restaurante
  });
});

it('recusa o horário que já passou ou está começando agora', () => {
  const agora = new Date('2027-03-03T12:30:00-03:00');
  expect(() => conferir('2027-03-03T12:00:00-03:00', agora)).toThrow('ainda não passaram');
  expect(() => conferir('2027-03-03T12:30:00-03:00', agora)).toThrow('ainda não passaram');
  expect(() => conferir('2027-03-03T13:00:00-03:00', agora)).not.toThrow();
});

describe('mudança de status', () => {
  const permitidas = [
    ['pendente', 'pendente'],
    ['pendente', 'confirmada'],
    ['pendente', 'cancelada'],
    ['confirmada', 'confirmada'],
    ['confirmada', 'cancelada'],
  ] as const;
  const proibidas = [
    ['confirmada', 'pendente'],
    ['cancelada', 'pendente'],
    ['cancelada', 'confirmada'],
    ['cancelada', 'cancelada'],
  ] as const;

  it.each(permitidas)('permite de %s para %s', (de, para) => {
    expect(() => exigirTransicaoValida(de, para)).not.toThrow();
  });

  it.each(proibidas)('recusa de %s para %s com 409', (de, para) => {
    expect(() => exigirTransicaoValida(de, para)).toThrow(expect.objectContaining({ status: 409 }));
  });

  it('cobre todas as combinações de status', () => {
    expect(permitidas.length + proibidas.length).toBe(STATUS_RESERVA.length ** 2);
  });
});
