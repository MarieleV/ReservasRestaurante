# API do Restaurante Nobre

Node.js, TypeScript, Express e PostgreSQL. Precisa do Node.js 22.12 ou mais recente e do Docker.

## Como rodar

1. Na raiz do repositório, suba o banco:

   ```bash
   docker compose up -d --wait
   ```

2. Em `back-end`, copie `.env.example` para `.env` e preencha `JWT_SECRET` (o comando para gerar está no arquivo).

3. Instale, crie as tabelas e inicie:

   ```bash
   npm install
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

A API responde em `http://localhost:3000/api`.

## Organização

Cada módulo em `src/modules` segue as mesmas camadas:

| Arquivo       | Responsabilidade                                        |
| ------------- | ------------------------------------------------------- |
| `*Routes`     | Liga cada endereço ao controller                        |
| `*Schemas`    | Descreve e valida a entrada com Zod                     |
| `*Controller` | Lê a requisição, chama o service e monta a resposta     |
| `*Service`    | Aplica as regras de negócio, sem conhecer rotas nem SQL |
| `*Repository` | Executa o SQL. É a única camada que acessa o banco      |

## Cadastro

`POST /api/clientes` é o único cadastro, e não exige login. A conta e o perfil de cliente são gravados na mesma transação. CPF e telefone podem vir com pontuação, mas são guardados só com números. O e-mail é guardado em minúsculas.

Administradores não são criados pela API: o cadastro deles é feito direto no banco.

## Sessão

| Rota                    | O que faz                                            |
| ----------------------- | ---------------------------------------------------- |
| `POST /api/auth/login`  | Confere e-mail e senha e grava o cookie `sessao`     |
| `GET /api/auth/me`      | Devolve id, nome, e-mail e papel de quem está logado |
| `POST /api/auth/logout` | Apaga o cookie                                       |

A sessão dura 1 hora e é um JWT guardado em cookie `HttpOnly`, `Secure` e `SameSite=Strict`: o JavaScript da página não consegue ler o token, e outros sites não conseguem usá-lo. Sair apaga o cookie do navegador, mas não invalida uma cópia do token antes do vencimento.

Depois de 10 senhas erradas em 15 minutos, o endereço IP recebe 429 até o fim do período.

## Quem pode fazer o quê

| Ação                                 | Cliente                      | Administrador     |
| ------------------------------------ | ---------------------------- | ----------------- |
| Listar usuários e clientes           | Não                          | Sim               |
| Ver ou excluir uma conta             | Somente a própria            | Qualquer uma      |
| Alterar uma conta                    | Somente a própria            | Somente a própria |
| Criar reserva                        | Sim                          | Não               |
| Listar, alterar ou cancelar reservas | Somente as próprias          | Todas             |
| Mudar o status da reserva            | Somente cancelar as próprias | Qualquer status   |

O papel é lido do banco a cada requisição. Ações restritas ao administrador respondem 403, e dados de outra pessoa respondem 404, para não revelar que existem.

## Regras de reserva

| Regra               | Valor                                            |
| ------------------- | ------------------------------------------------ |
| Dias                | Segunda a sexta                                  |
| Horários            | 12:00 a 14:30 e 19:00 a 22:00, a cada 30 minutos |
| Pessoas por reserva | 1 a 20                                           |
| Capacidade          | 15 reservas ativas por horário                   |
| Duplicidade         | 1 reserva ativa por cliente em cada dia          |
| Observações         | Opcionais, com até 500 caracteres                |

As mesmas regras valem ao criar e ao editar. Dia e horário são calculados em `America/Sao_Paulo`, qualquer que seja o fuso do servidor. Cancelar ou mudar só as observações é possível mesmo depois da data.

A capacidade e a duplicidade são garantidas mesmo com pedidos simultâneos. O [registro da decisão](../docs/adr/0001-capacidade-sob-concorrencia.md) explica como e compara as alternativas.

## Status e histórico

```text
pendente ──► confirmada
    │                 │
    └──► cancelada ◄──┘
```

- Uma reserva cancelada não muda mais. Para voltar, o cliente faz uma reserva nova.
- Uma confirmada não volta a pendente.
- Transição inválida responde 409.
- `DELETE /api/reservas/:id` cancela a reserva. Ela continua gravada, com o histórico.

Cada criação e cada mudança de status gravam uma linha em `reservas_eventos`, na mesma transação: status anterior, status novo, quem mudou (`cliente` ou `admin`) e quando. O banco recusa alterar ou apagar um evento. Os eventos só saem junto com a conta do cliente.

`usuarios`, `clientes` e `reservas` têm `atualizado_em`, que o banco atualiza a cada alteração. A ingestão de dados usa essa coluna para buscar só o que mudou.

## Formato dos erros

Todo erro devolve `message`. Quando há dados inválidos, a resposta 400 traz também `campos`:

```json
{
  "message": "Há dados inválidos na requisição.",
  "campos": [{ "campo": "numeroPessoas", "mensagem": "Informe um número de pessoas de 1 a 20." }]
}
```

## Logs e saúde

Os logs saem em JSON, uma linha por requisição. Cada resposta traz o cabeçalho `X-Request-Id`, o mesmo identificador que aparece no log. Senha, CPF, token e cookies nunca são registrados.

`GET /api/health` responde 200 quando a API e o banco funcionam e 503 quando o banco não responde.

## Scripts

| Comando               | O que faz                                           |
| --------------------- | --------------------------------------------------- |
| `npm run dev`         | Inicia e reinicia a cada alteração                  |
| `npm run build`       | Gera a versão de produção em `dist/`                |
| `npm start`           | Inicia a versão gerada pelo build                   |
| `npm run typecheck`   | Verifica os tipos, inclusive nos testes             |
| `npm run db:migrate`  | Aplica as migrations pendentes                      |
| `npm run db:rollback` | Desfaz a última migration                           |
| `npm run db:seed`     | Insere dados fictícios, somente em banco local      |
| `npm test`            | Roda os testes em um banco separado, `nobre_test`   |
| `npm run check`       | Formatação, lint, tipos, testes e build, como no CI |
| `npm run format`      | Corrige a formatação                                |

## Contas fictícias do seed

| Perfil        | E-mail            | Senha      |
| ------------- | ----------------- | ---------- |
| Administrador | `admin@nobre.com` | `admin123` |
| Cliente       | `ana@email.com`   | `123456`   |
