import { z } from 'zod';
import { createDocument, type ZodOpenApiOperationObject, type ZodOpenApiResponsesObject } from 'zod-openapi';
import { MAXIMO_DE_FALHAS } from '../middlewares/limiteLoginMiddleware.ts';
import { loginSchema } from '../modules/auth/authSchemas.ts';
import { NOME_COOKIE } from '../modules/auth/sessaoCookie.ts';
import { filtroClientesSchema, novoClienteSchema } from '../modules/clientes/clienteSchemas.ts';
import { CAPACIDADE_POR_HORARIO } from '../modules/reservas/reservaRegras.ts';
import {
  alteracaoReservaSchema,
  disponibilidadeSchema,
  filtroReservasSchema,
  novaReservaSchema,
} from '../modules/reservas/reservaSchemas.ts';
import { alteracaoUsuarioSchema } from '../modules/usuarios/usuarioSchemas.ts';
import { paginacaoSchema } from '../validation/paginacao.ts';
import { parametroId } from '../validation/validar.ts';
import {
  contaSchema,
  disponibilidadeRespostaSchema,
  erroSchema,
  idCriadoSchema,
  paginaDeClientesSchema,
  paginaDeReservasSchema,
  paginaDeUsuariosSchema,
  saudeSchema,
  usuarioSchema,
} from './respostas.ts';

// A mesma validação da API descreve as entradas: uma regra nova aparece aqui sem trabalho extra.

const json = <Schema>(schema: Schema, example?: unknown) => ({
  content: { 'application/json': example === undefined ? { schema } : { schema, example } },
});

/** Respostas de erro, todas no formato `Erro`. */
const ERROS = {
  400: [
    'Dados inválidos. `campos` indica o que foi recusado.',
    {
      message: 'Há dados inválidos na requisição.',
      campos: [{ campo: 'numeroPessoas', mensagem: 'Informe um número de pessoas de 1 a 20.' }],
    },
  ],
  401: ['Sem sessão, ou a sessão venceu.', { message: 'Faça login para continuar.' }],
  403: ['O papel de quem está conectado não permite a ação.', { message: 'Você não tem permissão para esta ação.' }],
  404: [
    'Não existe, ou é de outra pessoa. Os dois casos respondem igual, para não revelar o que existe.',
    { message: 'Reserva não encontrada.' },
  ],
  409: [
    'A ação conflita com uma regra. Quando um campo causa o conflito, `campos` o indica.',
    {
      message: 'Este horário está lotado. Escolha outro horário.',
      campos: [{ campo: 'dataHora', mensagem: 'Este horário está lotado. Escolha outro horário.' }],
    },
  ],
  429: ['Tentativas demais.', { message: 'Muitas tentativas de login. Aguarde e tente novamente.' }],
} as const;

type CodigoDeErro = keyof typeof ERROS;

/** Erros que a rota pode devolver. Um texto substitui a descrição padrão, e o exemplo, a mensagem. */
function erros(...codigos: (CodigoDeErro | [CodigoDeErro, string, string?])[]): ZodOpenApiResponsesObject {
  const respostas: ZodOpenApiResponsesObject = {};
  for (const item of codigos) {
    const [codigo, descricao, mensagem] = Array.isArray(item) ? item : [item];
    const [descricaoPadrao, exemplo] = ERROS[codigo];
    respostas[`${codigo}`] = {
      description: descricao ?? descricaoPadrao,
      ...json(erroSchema, mensagem ? { message: mensagem } : exemplo),
    };
  }
  return respostas;
}

const SEM_CONTEUDO = { 204: { description: 'Feito. A resposta não tem corpo.' } } as const;
const SESSAO = [{ sessao: [] }];
const PUBLICA: ZodOpenApiOperationObject['security'] = [];
const idNoCaminho = {
  path: z.object({ id: parametroId.shape.id.meta({ description: 'Id do registro.', example: '7' }) }),
};

const documento = createDocument(
  {
    openapi: '3.1.0',
    info: {
      title: 'Restaurante Nobre: API de reservas',
      version: '1.0.0',
      description: [
        'API de reservas de um restaurante, com limite de vagas por horário mesmo sob pedidos simultâneos.',
        '',
        '**Para testar aqui:** faça o login em `POST /api/auth/login`. O navegador guarda a sessão em um cookie',
        '`HttpOnly`, e as próximas chamadas desta página já vão autenticadas.',
        '',
        `**Regras:** segunda a sexta, das 12:00 às 14:30 e das 19:00 às 22:00, a cada 30 minutos;`,
        `${CAPACIDADE_POR_HORARIO} reservas por horário e uma reserva ativa por cliente em cada dia.`,
        'Datas e horários seguem o fuso America/Sao_Paulo.',
      ].join('\n'),
    },
    servers: [{ url: '/', description: 'Este servidor' }],
    tags: [
      { name: 'Sessão', description: 'Login e logout' },
      { name: 'Clientes', description: 'Cadastro e administração de clientes' },
      { name: 'Reservas', description: 'Disponibilidade, criação e acompanhamento' },
      { name: 'Usuários', description: 'Dados da conta' },
      { name: 'Saúde', description: 'Monitoramento' },
    ],
    security: SESSAO,
    components: {
      securitySchemes: {
        sessao: {
          type: 'apiKey',
          in: 'cookie',
          name: NOME_COOKIE,
          description: 'Criado pelo login. O JavaScript da página não consegue lê-lo.',
        },
      },
    },
    paths: {
      '/api/health': {
        get: {
          tags: ['Saúde'],
          summary: 'Verifica a API e o banco',
          security: PUBLICA,
          responses: {
            200: { description: 'A API e o banco respondem.', ...json(saudeSchema, { status: 'ok' }) },
            503: { description: 'O banco não respondeu.', ...json(saudeSchema, { status: 'indisponivel' }) },
          },
        },
      },

      '/api/auth/login': {
        post: {
          tags: ['Sessão'],
          summary: 'Entra na conta',
          description: `Depois de ${MAXIMO_DE_FALHAS} senhas erradas em 15 minutos, o mesmo endereço IP recebe 429.`,
          security: PUBLICA,
          requestBody: json(loginSchema.meta({ id: 'Login' }), { email: 'ana@email.com', senha: '123456' }),
          responses: {
            200: {
              description: 'Sessão criada.',
              headers: {
                'Set-Cookie': { description: `Cookie \`${NOME_COOKIE}\`, válido por 1 hora.`, schema: z.string() },
              },
              ...json(contaSchema),
            },
            ...erros(
              400,
              [401, 'E-mail ou senha incorretos. A mensagem não diz qual dos dois.', 'E-mail ou senha incorretos.'],
              429,
            ),
          },
        },
      },
      '/api/auth/me': {
        get: {
          tags: ['Sessão'],
          summary: 'Mostra quem está conectado',
          responses: { 200: { description: 'A conta da sessão.', ...json(contaSchema) }, ...erros(401) },
        },
      },
      '/api/auth/logout': {
        post: {
          tags: ['Sessão'],
          summary: 'Sai da conta',
          description: 'Funciona também com a sessão vencida.',
          security: PUBLICA,
          responses: SEM_CONTEUDO,
        },
      },

      '/api/clientes': {
        post: {
          tags: ['Clientes'],
          summary: 'Cadastra um cliente',
          description: 'Cria o usuário e o cliente juntos. Depois, entre pelo login.',
          security: PUBLICA,
          requestBody: json(novoClienteSchema.meta({ id: 'NovoCliente' }), {
            nome: 'Ana Lima',
            email: 'ana@email.com',
            cpf: '529.982.247-25',
            telefone: '(11) 99001-2345',
            senha: 'segredo123',
          }),
          responses: {
            201: { description: 'Cadastrado. O id é o do cliente.', ...json(idCriadoSchema) },
            ...erros(400, [409, 'E-mail ou CPF já em uso.', 'Este e-mail já está em uso.']),
          },
        },
        get: {
          tags: ['Clientes'],
          summary: 'Lista os clientes',
          description: 'Somente administradores. Em ordem de nome.',
          requestParams: { query: filtroClientesSchema },
          responses: {
            200: { description: 'Uma página de clientes.', ...json(paginaDeClientesSchema) },
            ...erros(400, 401, 403),
          },
        },
      },
      '/api/clientes/{id}': {
        delete: {
          tags: ['Clientes'],
          summary: 'Exclui um cliente',
          description: 'O cliente exclui o próprio cadastro; o administrador, qualquer um. Leva junto as reservas.',
          requestParams: idNoCaminho,
          responses: { ...SEM_CONTEUDO, ...erros(400, 401, [404, ERROS[404][0], 'Cliente não encontrado.']) },
        },
      },

      '/api/reservas': {
        post: {
          tags: ['Reservas'],
          summary: 'Cria uma reserva',
          description: 'Somente clientes. A reserva começa pendente, até o restaurante confirmar.',
          requestBody: json(novaReservaSchema.meta({ id: 'NovaReserva' }), {
            numeroPessoas: 4,
            dataHora: '2027-03-03T19:30:00-03:00',
            observacoes: 'Aniversário',
          }),
          responses: {
            201: { description: 'Reserva criada.', ...json(idCriadoSchema) },
            ...erros(
              [400, 'Dados inválidos, data passada, fim de semana ou fora dos horários.'],
              401,
              [403, 'Administradores não fazem reservas.', 'Somente clientes podem fazer reservas.'],
              [409, 'Horário lotado, ou o cliente já tem uma reserva ativa no dia.'],
            ),
          },
        },
        get: {
          tags: ['Reservas'],
          summary: 'Lista as reservas',
          description: 'O cliente vê as próprias; o administrador, todas. Em ordem de data e horário.',
          requestParams: { query: filtroReservasSchema },
          responses: {
            200: { description: 'Uma página de reservas.', ...json(paginaDeReservasSchema) },
            ...erros(400, 401),
          },
        },
      },
      '/api/reservas/disponibilidade': {
        get: {
          tags: ['Reservas'],
          summary: 'Mostra as vagas de um dia',
          description:
            'Somente os horários em que ainda dá para reservar. Fins de semana e dias passados devolvem a lista vazia.',
          requestParams: { query: disponibilidadeSchema },
          responses: {
            200: { description: 'As vagas de cada horário.', ...json(disponibilidadeRespostaSchema) },
            ...erros(400, 401),
          },
        },
      },
      '/api/reservas/{id}': {
        put: {
          tags: ['Reservas'],
          summary: 'Altera uma reserva',
          description: [
            'Envie só os campos que mudam. As regras da criação valem para a nova data e o novo número de pessoas.',
            '',
            'Status: `pendente` → `confirmada` → `cancelada`, ou `pendente` → `cancelada`. Uma reserva cancelada não',
            'muda mais. O cliente só pode cancelar; confirmar é com o restaurante.',
          ].join('\n'),
          requestParams: idNoCaminho,
          requestBody: json(alteracaoReservaSchema.meta({ id: 'AlteracaoReserva' }), { status: 'confirmada' }),
          responses: {
            ...SEM_CONTEUDO,
            ...erros(
              400,
              401,
              [
                403,
                'O cliente tentou um status que não seja cancelar.',
                'Somente o restaurante pode alterar a reserva para este status.',
              ],
              404,
              [
                409,
                'Transição de status inválida, horário lotado ou outra reserva ativa no dia.',
                'Esta reserva foi cancelada e não pode mais ser alterada.',
              ],
            ),
          },
        },
        delete: {
          tags: ['Reservas'],
          summary: 'Cancela uma reserva',
          description: 'A reserva não é apagada: fica cancelada, e o histórico registra quem cancelou.',
          requestParams: idNoCaminho,
          responses: {
            ...SEM_CONTEUDO,
            ...erros(400, 401, 404, [
              409,
              'A reserva já estava cancelada.',
              'Esta reserva foi cancelada e não pode mais ser alterada.',
            ]),
          },
        },
      },

      '/api/usuarios': {
        get: {
          tags: ['Usuários'],
          summary: 'Lista os usuários',
          description: 'Somente administradores. Inclui clientes e administradores, em ordem de nome.',
          requestParams: { query: paginacaoSchema },
          responses: {
            200: { description: 'Uma página de usuários.', ...json(paginaDeUsuariosSchema) },
            ...erros(400, 401, 403),
          },
        },
      },
      '/api/usuarios/{id}': {
        get: {
          tags: ['Usuários'],
          summary: 'Mostra uma conta',
          description: 'O cliente vê a própria conta; o administrador, qualquer uma.',
          requestParams: idNoCaminho,
          responses: {
            200: { description: 'A conta.', ...json(usuarioSchema) },
            ...erros(400, 401, [404, ERROS[404][0], 'Usuário não encontrado.']),
          },
        },
        put: {
          tags: ['Usuários'],
          summary: 'Altera a própria conta',
          description:
            'Ninguém altera a conta de outra pessoa, nem o administrador. Sem `senha`, ela continua a mesma.',
          requestParams: idNoCaminho,
          requestBody: json(alteracaoUsuarioSchema.meta({ id: 'AlteracaoUsuario' }), {
            nome: 'Ana Lima',
            email: 'ana@email.com',
            telefone: '11990012345',
          }),
          responses: {
            ...SEM_CONTEUDO,
            ...erros(
              400,
              401,
              [404, ERROS[404][0], 'Usuário não encontrado.'],
              [409, 'E-mail já em uso.', 'Este e-mail já está em uso.'],
            ),
          },
        },
        delete: {
          tags: ['Usuários'],
          summary: 'Exclui uma conta',
          description: 'O cliente exclui a própria conta; o administrador, qualquer uma. A sessão deixa de valer.',
          requestParams: idNoCaminho,
          responses: { ...SEM_CONTEUDO, ...erros(400, 401, [404, ERROS[404][0], 'Usuário não encontrado.']) },
        },
      },
    },
  },
  {
    // O `format` já descreve datas; o padrão que o Zod gera para elas só atrapalharia a leitura.
    override: ({ jsonSchema }) => {
      if (jsonSchema.format === 'date' || jsonSchema.format === 'date-time') delete jsonSchema.pattern;
    },
  },
);

export default documento;
