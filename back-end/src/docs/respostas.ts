import { z } from 'zod';
import 'zod-openapi';
import { STATUS_RESERVA } from '../modules/reservas/reservaRepository.ts';

// Formato das respostas da API. Os testes comparam as respostas reais com estes esquemas,
// e `strictObject` faz um campo a mais ou a menos falhar: a documentação não fica para trás.

const id = z.int().min(1).meta({ example: 7 });
const dataHora = z.iso.datetime().meta({ example: '2027-03-03T22:30:00.000Z' });
const status = z.enum(STATUS_RESERVA).meta({ example: 'pendente' });
const telefone = z.string().nullable().meta({ example: '11990012345' });

export const erroSchema = z
  .strictObject({
    message: z.string().meta({ example: 'Há dados inválidos na requisição.' }),
    campos: z
      .array(z.strictObject({ campo: z.string(), mensagem: z.string() }))
      .optional()
      .meta({ description: 'Somente em respostas 400, quando um campo foi recusado.' }),
  })
  .meta({ id: 'Erro' });

export const idCriadoSchema = z.strictObject({ id }).meta({ id: 'IdCriado' });

export const saudeSchema = z.strictObject({ status: z.enum(['ok', 'indisponivel']) }).meta({ id: 'Saude' });

export const contaSchema = z
  .strictObject({
    id,
    nome: z.string().meta({ example: 'Ana Lima' }),
    email: z.email().meta({ example: 'ana@email.com' }),
    papel: z.enum(['cliente', 'admin']),
  })
  .meta({ id: 'Conta', description: 'Quem está conectado.' });

export const usuarioSchema = z
  .strictObject({
    id,
    nome: z.string().meta({ example: 'Ana Lima' }),
    email: z.email().meta({ example: 'ana@email.com' }),
    cpf: z
      .string()
      .regex(/^\d{11}$/)
      .meta({ example: '52998224725' }),
    telefone,
  })
  .meta({ id: 'Usuario' });

export const clienteResumoSchema = usuarioSchema
  .extend({
    criadoEm: dataHora,
    reservasAtivas: z.int().min(0).meta({ description: 'Reservas pendentes ou confirmadas.', example: 1 }),
  })
  .meta({ id: 'ClienteResumo' });

export const reservaResumoSchema = z
  .strictObject({
    id,
    numeroPessoas: z.int().meta({ example: 4 }),
    dataHora,
    status,
    observacoes: z.string().nullable().meta({ example: 'Aniversário' }),
    nomeCliente: z.string().meta({ example: 'Ana Lima' }),
  })
  .meta({ id: 'Reserva' });

export const disponibilidadeRespostaSchema = z
  .strictObject({
    data: z.iso.date().meta({ example: '2027-03-03' }),
    horarios: z.array(
      z.strictObject({
        horario: z.string().meta({ example: '19:30' }),
        dataHora: dataHora.meta({
          description: 'O instante do horário. Envie este valor para criar a reserva.',
          example: '2027-03-03T22:30:00.000Z',
        }),
        vagas: z.int().min(0).meta({ example: 13 }),
      }),
    ),
  })
  .meta({ id: 'Disponibilidade' });

/** Uma página de uma listagem. */
export const paginaSchema = <Item extends z.ZodType>(item: Item, nome: string) =>
  z
    .strictObject({
      itens: z.array(item),
      pagina: z.int().min(1).meta({ example: 1 }),
      porPagina: z.int().min(1).meta({ example: 20 }),
      total: z.int().min(0).meta({ description: 'Registros de todas as páginas, com os filtros.', example: 1 }),
    })
    .meta({ id: nome });

export const paginaDeReservasSchema = paginaSchema(reservaResumoSchema, 'PaginaDeReservas');
export const paginaDeClientesSchema = paginaSchema(clienteResumoSchema, 'PaginaDeClientes');
export const paginaDeUsuariosSchema = paginaSchema(usuarioSchema, 'PaginaDeUsuarios');
