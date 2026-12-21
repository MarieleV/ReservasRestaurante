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

## Quem pode fazer o quê

| Ação                                | Cliente                      | Administrador     |
| ----------------------------------- | ---------------------------- | ----------------- |
| Listar usuários e clientes          | Não                          | Sim               |
| Ver ou excluir uma conta            | Somente a própria            | Qualquer uma      |
| Alterar uma conta                   | Somente a própria            | Somente a própria |
| Criar reserva                       | Sim                          | Não               |
| Listar, alterar ou excluir reservas | Somente as próprias          | Todas             |
| Mudar o status da reserva           | Somente cancelar as próprias | Qualquer status   |

O papel é lido do banco a cada requisição. Ações restritas ao administrador respondem 403, e dados de outra pessoa respondem 404, para não revelar que existem.

## Formato dos erros

Todo erro devolve `message`. Quando há dados inválidos, a resposta 400 traz também `campos`:

```json
{
  "message": "Há dados inválidos na requisição.",
  "campos": [{ "campo": "numeroPessoas", "mensagem": "Informe um número inteiro maior que zero." }]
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
