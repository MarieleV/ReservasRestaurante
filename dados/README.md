# Dados

Em Python:

- **[Gerador](#dados-sintéticos):** dois anos de reservas fictícias no banco local.
- **[Ingestão](#ingestão-incremental):** copia o que mudou no banco para arquivos Parquet, sem dados pessoais.
- **[Transformação](#transformação-com-dbt):** monta o modelo dimensional com dbt e DuckDB, a partir do Parquet, e testa a qualidade dos dados.
- **[Orquestração](#orquestração-com-airflow):** o Airflow roda tudo isso todo dia, com novas tentativas e aviso de falha.
- **[Painel](#painel-de-indicadores):** ocupação, cancelamentos, antecedência e recorrência, em Streamlit, com [três conclusões](#três-conclusões).

```mermaid
flowchart LR
    api[(PostgreSQL da API)] -- ingerir --> lago[Parquet em dados/lago]
    lago -- validar_carga --> staging[Staging e regras de qualidade]
    staging -- construir_tabelas_finais --> armazem[(DuckDB em dados/armazem)]
```

## Dados sintéticos

> **Todos os dados gerados aqui são fictícios.** Nomes, CPFs, e-mails, telefones e reservas são inventados por um programa. Os e-mails usam o domínio `example.com`, reservado para exemplos, e nenhum deles chega a uma pessoa real.

O seed da API cria quatro contas para testar as telas, mas não tem volume nem variação para análise. Este gerador simula dois anos de funcionamento do restaurante, para alimentar a camada analítica descrita em [docs/dados](../docs/dados/README.md).

### Como rodar

Precisa do Python 3.12 ou mais recente e do banco no ar (`docker compose up -d --wait` na raiz do repositório), com as migrations aplicadas (`npm run db:migrate` em `back-end`).

```powershell
cd dados
python -m venv .venv
.venv\Scripts\activate          # no Linux ou macOS: source .venv/bin/activate
pip install -e ".[dev]"

python -m gerador --limpar      # apaga os dados do banco local e carrega os gerados
```

Depois, rode `npm run db:seed` em `back-end` para recriar as contas de teste, como `admin@nobre.com`. Todas as contas geradas usam a senha `senha-ficticia`.

| Opção          | Padrão                                             | O que faz                                      |
| -------------- | -------------------------------------------------- | ---------------------------------------------- |
| `--semente`    | 42                                                 | Mesma semente e mesma referência, mesmos dados |
| `--referencia` | Hoje                                               | Último dia tratado como passado                |
| `--meses`      | 24                                                 | Meses de histórico                             |
| `--banco`      | `DATABASE_URL`, ou o banco do `docker-compose.yml` | Onde gravar                                    |
| `--limpar`     | Desligado                                          | Apaga todos os dados antes de carregar         |
| `--sem-carga`  | Desligado                                          | Só gera e mostra o resumo                      |

Com os valores padrão, são cerca de 22 mil clientes, 52 mil reservas e 100 mil eventos de status. A geração leva 2 segundos e a carga, 10.

### O que é simulado

| Comportamento | Como                                                                                                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Procura       | Varia por horário (pico às 20:00), dia da semana (sexta é o dia mais forte), mês (dezembro cheio, janeiro e julho fracos) e cresce 35% ao longo do período                  |
| Lotação       | Horários disputados lotam, e os pedidos excedentes são recusados, como na API                                                                                               |
| Antecedência  | 20% reservam no próprio dia; os demais, em média uma semana antes, até 60 dias                                                                                              |
| Confirmação   | O restaurante confirma 96% dos pedidos, com mediana de 2 horas. Pedidos feitos em cima da hora às vezes ficam sem confirmação                                               |
| Cancelamento  | Cerca de 10%, mais comum em reservas feitas com muita antecedência; a maioria nas últimas 24 horas e alguns depois do horário                                               |
| Clientes      | 40% dos pedidos vêm de clientes novos, que se cadastram na hora. Entre os que voltam, poucos clientes fiéis concentram muitas visitas. Alguns se cadastram e nunca reservam |

Os parâmetros ficam em [regras.py](src/gerador/regras.py).

### Garantias

**As regras da API valem em todos os momentos, não só no fim.** Os pedidos e cancelamentos dos dois anos entram em uma única fila, em ordem de tempo. Um horário nunca passa de 15 reservas ativas, e um cliente nunca tem duas ativas no mesmo dia, nem por um instante. Um cancelamento libera a vaga para quem pedir depois.

**O histórico é coerente.** Cada reserva tem os eventos de status que a API teria gravado, nas transições permitidas e em ordem de tempo. Nada acontece depois da data de referência.

**Os ids seguem a ordem de criação**, como o banco atribuiria se tudo tivesse chegado pela API. Isso importa para a ingestão incremental.

**A carga é tudo ou nada.** Os dados entram com `COPY`, em uma transação: se algo falhar, o banco fica como estava. A carga recusa um banco que não seja local e, sem `--limpar`, um banco que já tenha usuários.

## Ingestão incremental

A ingestão lê o banco da API e grava os dados em Parquet, a camada bruta de onde sai o modelo dimensional. Na primeira vez copia tudo; depois, só o que mudou.

### Como rodar

A ingestão troca o id de cada cliente por um pseudônimo, calculado com uma chave secreta. Gere a chave uma vez, guarde-a fora do repositório e use sempre a mesma: com outra chave, o mesmo cliente ganha outro pseudônimo, e o lago precisa ser refeito do zero.

```powershell
python -c "import secrets; print(secrets.token_hex(32))"   # gera uma chave
$env:INGESTAO_CHAVE_PSEUDONIMO = "<a chave gerada>"
ingerir                                                    # ou: python -m ingestao
```

| Opção              | Padrão                                               | O que faz                              |
| ------------------ | ---------------------------------------------------- | -------------------------------------- |
| `--banco`          | `INGESTAO_BANCO`, ou o banco do `docker-compose.yml` | De onde ler. A leitura não altera nada |
| `--lago`           | `dados/lago`, fora do Git                            | Onde gravar                            |
| `--janela-minutos` | 15                                                   | Quanto reler antes da marca d'água     |

Com os dados sintéticos padrão, a primeira execução copia 177 mil linhas em 3 segundos e ocupa 9 MB. As seguintes, sem mudanças, levam menos de meio segundo.

### O que é copiado

| Tabela             | Colunas                                                                                       | Muda por        |
| ------------------ | --------------------------------------------------------------------------------------------- | --------------- |
| `clientes`         | `cliente_chave`, `criado_em`, `atualizado_em`                                                 | `atualizado_em` |
| `reservas`         | `id`, `cliente_chave`, `numero_pessoas`, `data_hora`, `status`, `criado_em`, `atualizado_em`  | `atualizado_em` |
| `reservas_eventos` | `id`, `reserva_id`, `cliente_chave`, `status_anterior`, `status_novo`, `autor`, `ocorrido_em` | `ocorrido_em`   |

Nome, CPF, e-mail, telefone e observações nunca são lidos. As observações são texto livre e podem conter dados pessoais, como "aniversário da Maria". O pseudônimo é um HMAC-SHA256 do id: um hash comum seria fácil de reverter, porque os ids são 1, 2, 3...

Cada mudança de uma reserva vira uma nova linha, com o novo `atualizado_em`. A versão atual de cada reserva é a de `atualizado_em` mais recente.

```text
lago/
├── bruto/
│   ├── clientes/data_ingestao=2026-12-22/<execução>.parquet
│   ├── reservas/...
│   ├── reservas_eventos/...
│   └── exclusoes/...           # pseudônimos de quem excluiu a conta
└── _controle/
    ├── estado.json             # marca d'água de cada tabela
    └── execucoes.jsonl         # uma linha por execução: linhas lidas e gravadas, duração, erro
```

### Garantias

**Repetir não duplica.** Cada tabela guarda a maior data já lida, a marca d'água. A próxima execução lê a partir dela, e o estado lembra as versões já gravadas perto da marca para não gravá-las de novo.

**Linhas atrasadas não se perdem.** O PostgreSQL registra `now()` com a hora em que a transação começou. Uma transação lenta pode confirmar, depois de uma ingestão, uma linha com hora anterior à marca. Por isso a leitura começa 15 minutos antes da marca.

**Uma falha não deixa nada pela metade.** Cada arquivo é gravado com outro nome e renomeado no fim. A marca de uma tabela só avança depois que o arquivo dela está gravado. Todas as tabelas são lidas na mesma transação, então um evento nunca chega sem a sua reserva.

**Quem exclui a conta sai do lago.** Uma conta excluída some do banco com as reservas e os eventos, e nenhuma busca por data percebe isso. A cada execução, a ingestão compara os clientes do banco com os do lago, registra os ausentes em `exclusoes` e reescreve os arquivos sem as linhas deles, como pede a LGPD.

## Transformação com dbt

O dbt lê o Parquet do lago e cria, num arquivo DuckDB, as tabelas do [modelo dimensional](../docs/dados/README.md). O DuckDB roda dentro do processo, sem servidor, e lê Parquet direto: para este volume, não é preciso um banco analítico à parte.

### Como rodar

Depois da ingestão:

```powershell
cd transformacao
dbt build --profiles-dir .      # cria tudo e roda os testes
```

O resultado fica em `dados/armazem/nobre.duckdb`, fora do Git. Para abrir: `duckdb ../armazem/nobre.duckdb`, ou `duckdb.connect()` no Python.

| Variável ou opção                         | Padrão                                           | O que faz                                                                |
| ----------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------ |
| `NOBRE_LAGO`                              | `../lago`                                        | Onde está o Parquet                                                      |
| `NOBRE_ARMAZEM`                           | `../armazem/nobre.duckdb`                        | Onde criar as tabelas                                                    |
| `--vars "data_de_referencia: 2026-12-01"` | O dia da última ingestão, no fuso do restaurante | Último dia tratado como passado                                          |
| `--vars "horas_sem_ingestao_aceitas: 48"` | 26                                               | Há quanto tempo a última ingestão pode ter sido, antes de o build falhar |
| `--full-refresh`                          | Desligado                                        | Reconstrói também o fato incremental do zero                             |

Com os dados sintéticos padrão, o `dbt build` leva cerca de 5 segundos, com os 49 testes, além do tempo de o dbt iniciar.

### Camadas

| Camada        | Modelos                                                                         | O que faz                                                                                       |
| ------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Fontes        | `lago.clientes`, `lago.reservas`, `lago.reservas_eventos`, `controle.execucoes` | Os arquivos Parquet e o registro das ingestões, lidos direto pelo DuckDB                        |
| Staging       | `stg_clientes`, `stg_reservas`, `stg_reservas_eventos`, `stg_ingestoes`         | Fica a versão mais recente de cada linha; nomes do modelo; dia e horário no fuso do restaurante |
| Intermediária | `int_carga`                                                                     | A carga que alimenta as tabelas finais e a data de referência. Todas as finais passam por aqui  |
| Dimensões     | `dim_data`, `dim_horario`, `dim_cliente`                                        | Calendário, os 13 horários (do seed `horarios.csv`) e os clientes                               |
| Fatos         | `fct_reservas`, `fct_eventos_reserva`, `fct_ocupacao_horario`                   | As tabelas do [dicionário](../docs/dados/dicionario.md)                                         |

As colunas e os tipos das tabelas finais estão declarados em `models/marts/_marts.yml`, com contrato: se um modelo devolver outra coluna ou outro tipo, o build falha.

**O fato de eventos é incremental.** Cada execução processa só os eventos das ingestões a partir da última já processada, pela partição `data_ingestao`. Um evento atrasado chega ao lago numa ingestão posterior, então também entra. Os demais modelos são reconstruídos a cada execução: são pequenos, e `foi_realizada` muda com a data de referência.

**Quem exclui a conta sai também do DuckDB.** A ingestão apaga as linhas do lago, e as tabelas reconstruídas deixam de tê-las. No fato incremental, um `post_hook` apaga os eventos de clientes que não existem mais.

### Qualidade dos dados

Os testes rodam dentro do `dbt build`, na ordem do pipeline. As regras abaixo ficam presas aos modelos de staging: quando uma falha, o dbt não constrói nenhuma tabela final que venha dos dados (só a `dim_horario`, que vem do CSV), e as do build anterior ficam como estavam. Assim, um erro nos dados não chega às tabelas finais.

| Regra                                        | O que confere                                                        |
| -------------------------------------------- | -------------------------------------------------------------------- |
| `reservas_somente_em_dias_de_atendimento`    | Nenhuma reserva no sábado ou no domingo                              |
| `horario_nao_passa_da_capacidade`            | Ocupação de até 100%: no máximo 15 reservas ativas por horário       |
| `uma_reserva_ativa_por_cliente_por_dia`      | Como na API, uma reserva não cancelada por cliente e por dia         |
| `quantidades_iguais_a_origem`                | O lago tem tantos clientes, reservas e eventos quanto o banco tinha  |
| `ingestao_recente`                           | A última ingestão bem-sucedida tem no máximo 26 horas (configurável) |
| `numero_de_pessoas_entre_1_e_20`             | Número de pessoas dentro do limite da API                            |
| `status_da_reserva_valido` e semelhantes     | Valores aceitos de status e de autor                                 |
| `reserva_de_cliente_existente` e semelhantes | Relacionamentos: toda reserva tem cliente, todo evento tem reserva   |
| `unique` e `not_null`                        | Chaves únicas e não vazias                                           |

Depois de construídas, as tabelas finais passam por outras verificações: relacionamentos com as dimensões, um registro por dia e horário, todos os horários de todos os dias de atendimento, o último evento igual ao status atual, a data de cancelamento coerente, a quantidade de reservas igual à da origem e nenhuma coluna pessoal.

**Por que `int_carga`.** O dbt só deixa de construir um modelo, depois de um teste que falhou, se o modelo depender de todos os modelos que o teste lê. `int_carga` depende de todo o staging, e todas as tabelas finais dependem dele. Assim, qualquer regra barra todas as finais. Um teste do pytest confere isso no `manifest.json` do dbt.

Quando uma regra falha, a saída diz qual foi e onde estão os registros:

```text
[ERROR]: in test reservas_somente_em_dias_de_atendimento (tests\generic\regras_de_reserva.sql)
Got 1 result, configured to fail if != 0
See test failures:
select * from "nobre"."main_falhas"."reservas_somente_em_dias_de_atendimento"
```

A tabela de falhas tem as linhas que violaram a regra, com o id da reserva, o dia e o horário. Cada regra devolve o que é preciso para achar o problema: a de capacidade, por exemplo, devolve o dia, o horário, quantas reservas ativas havia e os ids delas.

### As perguntas de negócio

Cada pergunta da D01 tem uma consulta em `transformacao/analyses`, em SQL simples sobre as tabelas finais:

| Pergunta                                                        | Consulta                      |
| --------------------------------------------------------------- | ----------------------------- |
| Qual é a ocupação por dia e horário?                            | `pergunta_1_ocupacao.sql`     |
| Qual é a taxa de cancelamento, e com que antecedência acontece? | `pergunta_2_cancelamento.sql` |
| Com quantos dias de antecedência os clientes reservam?          | `pergunta_3_antecedencia.sql` |
| Quantos clientes voltam?                                        | `pergunta_4_retorno.sql`      |

### Documentação e linhagem

A documentação do dbt fica publicada em [marielev.github.io/ReservasRestaurante/](https://marielev.github.io/ReservasRestaurante/). Ela mostra cada modelo e coluna com a descrição, os testes de cada um e o grafo de linhagem, das fontes Parquet às tabelas finais.

O workflow [Dados](../.github/workflows/dados.yml) a gera e publica a cada push na `main`, a partir da amostra do CI. Para ver localmente, depois do `dbt build`:

```powershell
dbt docs generate --profiles-dir .
dbt docs serve --profiles-dir . --port 8081   # a 8080 é a do Airflow
```

## Orquestração com Airflow

A DAG `pipeline_dados` roda todo dia às 4:00, no fuso do restaurante, em três tarefas:

| Tarefa                     | O que faz                                                                  | Tempo limite |
| -------------------------- | -------------------------------------------------------------------------- | ------------ |
| `ingerir`                  | Copia para o lago o que mudou no banco da API                              | 15 minutos   |
| `validar_carga`            | `dbt build` do staging, com as [regras de qualidade](#qualidade-dos-dados) | 20 minutos   |
| `construir_tabelas_finais` | `dbt build` das dimensões e dos fatos, com as verificações deles           | 20 minutos   |

As duas tarefas do dbt, juntas, são o mesmo que um `dbt build` completo. Separadas, o Airflow mostra em que ponto o pipeline parou. A lógica fica em `src/pipeline`, sem depender do Airflow; a DAG, em `orquestracao/dags`, só a chama.

### Como rodar

O Airflow roda no Docker, no perfil `dados` do Compose, com um PostgreSQL próprio para os metadados. Sem o perfil, `docker compose up` continua subindo só o banco da API.

Primeiro, crie um arquivo `.env` na raiz do repositório a partir do `.env.example` e preencha a chave do pseudônimo. Depois, na raiz:

```powershell
docker compose --profile dados run --rm airflow airflow dags test pipeline_dados
```

Esse comando roda a DAG uma vez, do início ao fim, contra o banco `nobre` local, e grava em `dados/lago` e `dados/armazem`. Na primeira vez, a imagem é construída, o que leva alguns minutos.

Para a interface e o agendamento diário:

```powershell
docker compose --profile dados up -d
docker compose exec airflow cat /opt/airflow/simple_auth_manager_passwords.json.generated   # senha do usuário admin
```

A interface fica em http://localhost:8080, aceitando conexões só da própria máquina.

### Falhas

| Falha                                           | O que acontece                                                                                       |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Técnica: banco fora do ar, disco cheio          | Duas novas tentativas, com espera crescente a partir de 1 minuto                                     |
| Regra de qualidade                              | Falha de vez, sem nova tentativa: repetir não conserta o dado. As tabelas finais não são construídas |
| Configuração: falta `INGESTAO_CHAVE_PSEUDONIMO` | Falha de vez, sem nova tentativa                                                                     |
| Execução inteira passa de 1 hora                | A execução é interrompida                                                                            |

Quando uma tarefa falha de vez, o aviso vai para o log e, se `ALERTA_WEBHOOK_URL` estiver definida, para o webhook (Slack, Discord ou Teams). Numa falha de qualidade, o aviso diz a regra, quantos registros a violaram, a consulta que mostra todos e os primeiros deles:

```text
Pipeline de dados falhou: pipeline_dados.validar_carga, execução manual__2026-12-23T17:27:00, tentativa 1.
2 regra(s) de qualidade falharam em validar_carga. As tabelas finais não foram construídas.
- evento_de_reserva_existente: 2 registro(s). Todos em: select * from "nobre"."main_falhas"."evento_de_reserva_existente"
- quantidades_iguais_a_origem: 1 registro(s). Todos em: select * from "nobre"."main_falhas"."quantidades_iguais_a_origem"
    tabela=reservas, na_origem=7359, no_destino=7358, diferenca=-1
```

### Reprocessar um período

Quando faltam dados no lago (um arquivo perdido, uma linha que não chegou) ou depois de corrigir algo na origem, reprocesse os dias afetados:

```powershell
docker compose --profile dados run --rm airflow airflow dags test pipeline_dados -c '{\"reprocessar_desde\": \"2026-11-01\", \"reprocessar_ate\": \"2026-11-30\"}'
```

Na interface, use **Trigger** com os mesmos parâmetros. Sem o Airflow: `ingerir --reprocessar-desde 2026-11-01 --reprocessar-ate 2026-11-30`, e depois o `dbt build`.

A ingestão relê da origem as linhas alteradas nesses dias e grava só as versões que ainda não estão no lago. A marca d'água não muda, então a execução diária seguinte continua de onde parou. Depois, as tabelas são reconstruídas. **Reprocessar o mesmo período de novo não grava nada:** o lago e as tabelas ficam iguais.

## Painel de indicadores

![Topo do painel: filtros de período e horários, cinco indicadores e o mapa de calor da ocupação por dia e horário](../docs/dados/painel.png)

O painel responde às [quatro perguntas de negócio](../docs/dados/README.md#perguntas-de-negócio) com as fórmulas de [metricas.md](../docs/dados/metricas.md). Ele lê o armazém DuckDB que o dbt constrói, somente leitura e somente as tabelas finais. Para rodar, depois do `dbt build`:

```powershell
pip install -e ".[painel]"
streamlit run src/painel/app.py      # abre em http://localhost:8501
```

O armazém padrão é `armazem/nobre.duckdb`; outro, com `NOBRE_ARMAZEM`. Com o painel aberto, um `dbt build` pode rodar normalmente: o painel abre o arquivo a cada interação e o fecha em seguida.

| Seção                   | O que mostra                                                                 |
| ----------------------- | ---------------------------------------------------------------------------- |
| Indicadores             | Ocupação, cancelamento, medianas das duas antecedências e retorno em 90 dias |
| Ocupação                | Mapa de calor por dia da semana e horário, e a evolução mês a mês            |
| Cancelamentos           | Quem cancelou e quanto tempo antes do horário, por faixa                     |
| Antecedência da reserva | Com quantos dias de antecedência os clientes reservam, por faixa             |
| Recorrência             | Quantos clientes voltaram em até 90 dias, por mês da primeira visita         |

Os filtros são o período, pelo dia da reserva, e os horários. O padrão são os últimos 12 meses até a data de referência, com todos os horários. Cada gráfico tem os dados em tabela, em **Ver os dados**.

As consultas ficam em `src/painel/indicadores.py`, sem depender do Streamlit; `src/painel/app.py` só monta a tela.

### Três conclusões

**Os dados são sintéticos.** Os padrões abaixo vêm das premissas do [gerador](#dados-sintéticos), não de um restaurante real. O que eles mostram é que o pipeline recupera esses padrões, e que decisão cada um apoiaria num restaurante de verdade. Os números são do histórico padrão: semente 42, 24 meses até 23/12/2026.

1. **A sexta e os horários de pico enchem; a segunda e as pontas dos turnos ficam vazias.** A ocupação é de 63% na sexta e de 31% na segunda. Os horários de 12:30, 13:00, 20:00 e 20:30 ficam com 66% e, na sexta, lotam em 45% das vezes. Os de 14:30 e 22:00 ficam com 16%. Antes de pensar em mais mesas, vale levar clientes para a segunda e para as pontas dos turnos.
2. **Metade dos cancelamentos chega com menos de um dia de aviso.** São canceladas 10,4% das reservas, 85% delas pelo cliente. Desses cancelamentos, 52% acontecem a menos de 24 horas do horário, e 5% depois dele. Uma confirmação pedida na véspera e uma lista de espera nos horários de pico, onde uma mesa liberada em cima da hora ainda encontra cliente, atacariam isso.
3. **Cerca de 1 em cada 5 clientes novos volta em 90 dias, e a média do histórico inteiro engana.** Nas coortes de 2026, 18,6% dos 7.378 clientes voltaram. No histórico inteiro, a taxa sobe para 30%, porque as três primeiras coortes passam de 60%: quando a observação começa, os primeiros a aparecer são os clientes frequentes, que já vinham antes. Por isso o painel mostra o retorno por coorte.

## Testes

```powershell
ruff check .
ruff format --check .
pytest
```

No CI, o workflow [Dados](../.github/workflows/dados.yml) roda essas verificações e depois uma amostra pelo mesmo caminho do uso real: cria o esquema com as migrations da API (`npm run db:migrate`), gera três meses de dados, ingere e roda o `dbt build`. A quantidade de linhas de cada tabela final aparece no resumo da execução.

Ele roda só quando muda algo que o pipeline lê: a pasta `dados/` ou `back-end/migrations/`. Assim, uma migration que quebra o pipeline, como renomear uma coluna que a ingestão lê, deixa o CI vermelho no próprio PR.

Os testes do gerador conferem:

- as regras de reserva em todos os momentos, reproduzindo os acontecimentos em ordem;
- que as regras do gerador são as mesmas do código da API, lidas de `reservaRegras.ts`;
- que a mesma semente gera os mesmos dados;
- que cada métrica da D01 tem casos para medir;
- a carga num banco temporário, com as migrations do back-end.

Os da ingestão, em bancos temporários com dados gerados:

- que repetir não grava nada, e que a versão mais recente de cada reserva no lago é a do banco;
- uma transação lenta que confirma depois da ingestão: com a janela a linha chega, sem ela se perderia;
- uma falha no meio da gravação: nenhum arquivo pela metade, e a execução seguinte completa sem duplicar;
- que nenhuma coluna e nenhum valor pessoal chega ao lago;
- que a exclusão de uma conta remove as linhas dela de todas as tabelas.

Os da transformação rodam o pipeline inteiro (gerar, carregar, ingerir e `dbt build`) e conferem:

- que as tabelas finais têm exatamente as colunas do dicionário da D01, na mesma ordem, e nenhuma coluna pessoal;
- que `fct_reservas` e `fct_eventos_reserva` batem com o banco, linha a linha, inclusive o dia no fuso do restaurante;
- que a ocupação tem todos os horários de todos os dias de atendimento, com zero nos vazios, e soma as reservas ativas da origem;
- que as quatro perguntas de negócio respondem;
- depois de alterar o banco e rodar de novo: o fato de eventos não é reconstruído, recebe o evento novo sem duplicar, e quem excluiu a conta sai de todas as tabelas.

Os de qualidade estragam os dados de propósito e conferem que o build para antes das tabelas finais, com a regra e os registros certos na saída:

- uma reserva no sábado, um horário com 16 reservas ativas e uma reserva de 25 pessoas, gravados direto no banco;
- uma reserva que se perdeu entre o banco e o lago;
- uma ingestão mais antiga do que o aceito, com os dados corretos;
- e, pelo `manifest.json`, que cada regra está presa a um modelo do qual todas as tabelas finais dependem.

Os da orquestração rodam as etapas da DAG sem o Airflow e conferem:

- que as duas etapas do dbt, juntas, executam todos os modelos e testes uma vez cada;
- que uma regra de qualidade que falha gera a mensagem com a regra e os registros, e não ganha nova tentativa;
- que um erro técnico, como o lago inexistente, ganha;
- que reprocessar o período recupera a reserva perdida e faz a validação voltar a passar;
- o aviso no webhook, no log, e com o webhook fora do ar.

Os do painel constroem o armazém e copiam dele, para outro arquivo, somente as tabelas que o painel declara ler. Contra essa cópia, conferem:

- que cada indicador dá o mesmo número que a consulta de referência da [metricas.md](../docs/dados/metricas.md), lida do próprio arquivo;
- que toda métrica com consulta na documentação é conferida;
- as faixas de antecedência, contadas uma a uma em Python com os limites da documentação;
- os filtros de período e de horário, e um período sem dados;
- que o painel abre sem erro, recalcula com um horário só e explica o que fazer sem horário ou sem armazém.

`tests/test_dag.py` confere a configuração da DAG (ordem das tarefas, novas tentativas, tempos limite, aviso, agenda). Precisa do Airflow, então roda no contêiner e fica pulado no Windows:

```powershell
docker compose --profile dados run --rm airflow bash -c "pip install -q pytest && cd /opt/dados && python -m pytest -p no:cacheprovider -o addopts='' tests/test_dag.py"
```
