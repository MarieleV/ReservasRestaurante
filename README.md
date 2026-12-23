<h1 align="center">🍽️ Restaurante Nobre</h1>

<p align="center">
  Sistema de reservas de mesas, com área do cliente e painel administrativo.
</p>

<p align="center">
  <a href="https://github.com/MarieleV/ReservasRestaurante/actions/workflows/ci.yml"><img src="https://github.com/MarieleV/ReservasRestaurante/actions/workflows/ci.yml/badge.svg?branch=develop" alt="Situação do CI" /></a>
  <a href="https://github.com/MarieleV/ReservasRestaurante/actions/workflows/dados.yml"><img src="https://github.com/MarieleV/ReservasRestaurante/actions/workflows/dados.yml/badge.svg?branch=develop" alt="Situação do pipeline de dados" /></a>
  <img src="https://img.shields.io/badge/status-em%20desenvolvimento-475569" alt="Status: em desenvolvimento" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-334155" alt="Licença MIT" /></a>
</p>

<p align="center">
  <a href="#funcionalidades">Funcionalidades</a> ·
  <a href="#tecnologias">Tecnologias</a> ·
  <a href="#como-rodar">Como rodar</a> ·
  <a href="#arquitetura">Arquitetura</a> ·
  <a href="#próximos-passos">Próximos passos</a>
</p>

> [!NOTE]
> **O projeto ainda está em construção.** Todas as telas já usam a API, e nenhum dado fica salvo no navegador. Os testes de ponta a ponta e o deploy ainda estão por vir, então use a API somente em ambiente local.

## Funcionalidades

Disponíveis na interface:

| Cliente                                        | Administrador                                         |
| ---------------------------------------------- | ----------------------------------------------------- |
| Criar conta, editar e excluir o perfil         | Ver as reservas por dia, com atualização a cada 30 s  |
| Reservar escolhendo só entre horários com vaga | Buscar reservas pelo cliente e filtrar pela situação  |
| Editar ou cancelar uma reserva                 | Confirmar ou cancelar reservas                        |
| Acompanhar o status de cada reserva            | Buscar clientes por nome, e-mail ou CPF, e excluí-los |

Regras, conferidas pela API em cada pedido:

- Atendimento de segunda a sexta, das 12:00 às 14:30 e das 19:00 às 22:00, a cada 30 minutos
- Até 20 pessoas por reserva e 15 reservas por horário
- Uma reserva ativa por cliente em cada dia

## Tecnologias

| Camada             | Tecnologias                                                               |
| ------------------ | ------------------------------------------------------------------------- |
| **Front-end**      | React 19, TypeScript, Vite, Tailwind CSS, React Router e TanStack Query   |
| **Back-end**       | Node.js, Express 5, TypeScript, Zod e Pino                                |
| **Banco de dados** | PostgreSQL 17, com migrations em SQL (node-pg-migrate)                    |
| **Dados**          | Python, Parquet (PyArrow), dbt, DuckDB, Airflow, Streamlit, pytest e Ruff |
| **Autenticação**   | JWT em cookie HttpOnly e bcrypt, na API                                   |
| **Testes**         | Vitest, Testing Library e Supertest                                       |
| **Qualidade**      | ESLint, Prettier, GitHub Actions e Dependabot                             |
| **Ambiente local** | Docker Compose                                                            |

## Como rodar

Você precisa do [Node.js](https://nodejs.org/) 22.12 ou mais recente. Para a API, também do [Docker](https://www.docker.com/).

```bash
git clone https://github.com/MarieleV/ReservasRestaurante.git
cd ReservasRestaurante
```

### API

1. Com o Docker aberto, suba o banco na raiz do repositório e prepare o back-end:

   ```bash
   docker compose up -d --wait
   cd back-end
   npm install
   cp .env.example .env
   ```

2. Gere um segredo e cole o resultado em `JWT_SECRET`, no arquivo `.env`:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

3. Crie as tabelas, insira os dados fictícios e inicie:

   ```bash
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

A API responde em `http://localhost:3000/api`, com a documentação interativa em `http://localhost:3000/api/docs`.

### Interface

Entra, cadastra e mantém a sessão pela API, então a API precisa estar rodando.

```bash
cd front-end
npm install
npm run dev
```

Abra `http://localhost:5173` e entre com uma das contas fictícias que o `npm run db:seed` criou:

| Perfil        | E-mail            | Senha      |
| ------------- | ----------------- | ---------- |
| Administrador | `admin@nobre.com` | `admin123` |
| Cliente       | `ana@email.com`   | `123456`   |

O Vite repassa `/api` para a API, então a página e a API ficam na mesma origem. A sessão fica num cookie HttpOnly, que o JavaScript da página não lê, e nada da autenticação vai para o `localStorage`. Uma reserva feita como cliente aparece no painel do administrador aberto em outro navegador.

### Testes

Rode `npm run check` em `front-end` ou `back-end`. São as mesmas verificações do CI. Os testes do back-end usam um PostgreSQL real, então o banco precisa estar no ar.

O pipeline de dados tem um workflow próprio, que roda quando `dados/` ou as migrations mudam: veja os [testes de dados](dados/README.md#testes).

### Dados

Para ter dois anos de reservas fictícias no banco local, copiá-las para Parquet, montar o modelo dimensional, orquestrar tudo com o Airflow e abrir o [painel de indicadores](dados/README.md#painel-de-indicadores), siga o guia de [dados](dados/README.md). A documentação do dbt, com a linhagem dos dados, fica em [marielev.github.io/ReservasRestaurante/](https://marielev.github.io/ReservasRestaurante/).

Todos os comandos estão nos guias do [front-end](front-end/README.md), do [back-end](back-end/README.md) e de [dados](dados/README.md).

## Arquitetura

O projeto é um **monolito modular**: uma única API, com o código separado por domínio de negócio. Isso mantém as fronteiras claras sem o custo de operar vários serviços.

```mermaid
flowchart LR
    Front["Front-end<br/>React"] -- "/api, com o cookie de sessão" --> API["API<br/>Express"]
    API --> Banco[("PostgreSQL")]
```

```text
.
├── .github/                # CI e Dependabot
├── back-end/
│   ├── migrations/         # Esquema do banco, versionado em SQL
│   ├── scripts/            # Migrations e dados fictícios
│   ├── src/
│   │   ├── config/         # Banco e variáveis de ambiente
│   │   ├── errors/         # Erros HTTP
│   │   ├── middlewares/    # Autenticação e tratamento de erros
│   │   ├── modules/        # auth, clientes, health, reservas e usuarios
│   │   ├── types/          # Tipos que estendem o Express
│   │   ├── validation/     # Validação das entradas com Zod
│   │   ├── app.ts          # Rotas
│   │   └── server.ts       # Inicialização
│   └── test/               # Testes da API com banco real
├── dados/                  # Dados sintéticos, ingestão para Parquet e modelos dbt
├── docs/
│   ├── adr/                # Decisões técnicas
│   └── dados/              # Modelo dimensional, métricas e dicionário
├── front-end/
│   └── src/
│       ├── modules/        # admin, auth, client e reservation
│       ├── routes/         # Navegação
│       ├── shared/         # Componentes, tipos e utilitários
│       ├── store/          # Estado e operações da aplicação
│       └── test/           # Configuração dos testes
└── docker-compose.yml      # PostgreSQL para desenvolvimento
```

### Destaque: a disputa pela última mesa

O restaurante aceita 15 reservas por horário. Se cada pedido apenas contar as reservas e gravar a sua, pedidos simultâneos ultrapassam o limite: em um experimento com 30 clientes ao mesmo tempo, até 23 foram aceitos.

A API usa um bloqueio por horário no PostgreSQL e aceita exatamente 15. O [registro da decisão](docs/adr/0001-capacidade-sob-concorrencia.md) compara as alternativas, e um [teste automatizado](back-end/test/concorrencia.test.ts) repete a disputa a cada mudança no código.

<details>
  <summary><b>Requisitos do projeto</b></summary>

Estes são os requisitos definidos para o sistema completo. Nem todos foram concluídos: o andamento está nas [issues](https://github.com/MarieleV/ReservasRestaurante/issues).

| ID        | Requisito funcional                                                       |
| --------- | ------------------------------------------------------------------------- |
| **RF001** | Cadastrar clientes com nome, e-mail, telefone e CPF                       |
| **RF002** | Permitir que clientes editem e excluam seus cadastros                     |
| **RF003** | Permitir que administradores vejam a lista de clientes                    |
| **RF004** | Permitir reservas com data, horário e número de pessoas                   |
| **RF005** | Permitir a edição ou o cancelamento de reservas                           |
| **RF006** | Exibir aos administradores a lista de reservas ativas                     |
| **RF007** | Permitir a confirmação de reservas                                        |
| **RF008** | Mostrar ao cliente o status da reserva: pendente, confirmada ou cancelada |

| ID         | Requisito não funcional                                            |
| ---------- | ------------------------------------------------------------------ |
| **RNF001** | Armazenar clientes, reservas e disponibilidade em banco de dados   |
| **RNF002** | Responder em menos de 10 segundos                                  |
| **RNF003** | Suportar no mínimo 30 reservas simultâneas sem perda de desempenho |
| **RNF004** | Ter autenticação segura, com e-mail e senha                        |
| **RNF005** | Aceitar reservas somente no horário de funcionamento               |
| **RNF006** | Armazenar as senhas de forma segura                                |
| **RNF007** | Apresentar mensagens de erro claras                                |
| **RNF008** | Estar disponível a maior parte do tempo                            |
| **RNF009** | Limitar as reservas simultâneas à capacidade do restaurante        |
| **RNF010** | Impedir reservas duplicadas para o mesmo cliente                   |

</details>

## Próximos passos

1. **Integração:** formulários, acessibilidade no celular e testes de ponta a ponta
2. **Nuvem:** infraestrutura na AWS com Terraform e deploy automático

O planejamento detalhado está nos [marcos do projeto](https://github.com/MarieleV/ReservasRestaurante/milestones).

## Autoria

Desenvolvido por **Mariele Vieira**: [GitHub](https://github.com/MarieleV) · [LinkedIn](https://www.linkedin.com/in/mariele-vieira) · [E-mail](mailto:silvamariele797@gmail.com)

A primeira versão, de 2025, foi feita em grupo com **Maria Giuliari** ([GitHub](https://github.com/maria-giuliari)), que participou da documentação e dos requisitos.

Distribuído sob a licença [MIT](LICENSE).
