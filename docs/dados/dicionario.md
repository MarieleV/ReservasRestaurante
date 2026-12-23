# Dicionário de dados

Tabelas finais da camada analítica. Os tipos são os do DuckDB. Instantes ficam em UTC (`TIMESTAMPTZ`), e datas usam o dia em `America/Sao_Paulo`.

Origem: `r` é `reservas`, `e` é `reservas_eventos` e `c` é `clientes`, tabelas do PostgreSQL da API.

## dim_data

Um dia do calendário, de 1º de janeiro do primeiro ano com reservas até 31 de dezembro do ano seguinte ao da data de referência.

| Coluna               | Tipo      | Descrição                                             |
| -------------------- | --------- | ----------------------------------------------------- |
| `data`               | `DATE`    | Chave. O dia                                          |
| `ano`                | `INTEGER` | 2027                                                  |
| `trimestre`          | `INTEGER` | De 1 a 4                                              |
| `mes`                | `INTEGER` | De 1 a 12                                             |
| `nome_do_mes`        | `VARCHAR` | Janeiro a dezembro                                    |
| `semana_iso`         | `INTEGER` | Semana do ano, no padrão ISO 8601                     |
| `dia_da_semana`      | `INTEGER` | De 1, segunda-feira, a 7, domingo                     |
| `nome_dia_da_semana` | `VARCHAR` | Segunda-feira a domingo                               |
| `restaurante_abre`   | `BOOLEAN` | Verdadeiro de segunda a sexta. Não considera feriados |
| `dia_passado`        | `BOOLEAN` | Verdadeiro até a data de referência, inclusive        |

## dim_horario

Um horário de atendimento. São 13 linhas.

| Coluna       | Tipo      | Descrição                                                     |
| ------------ | --------- | ------------------------------------------------------------- |
| `horario`    | `VARCHAR` | Chave. Como `19:30`                                           |
| `hora`       | `INTEGER` | 19                                                            |
| `minuto`     | `INTEGER` | 0 ou 30                                                       |
| `turno`      | `VARCHAR` | `almoço`, das 12:00 às 14:30, ou `jantar`, das 19:00 às 22:00 |
| `ordem`      | `INTEGER` | Posição no dia, de 1 a 13, para ordenar gráficos              |
| `capacidade` | `INTEGER` | Reservas aceitas no horário. Hoje, 15 em todos                |

## dim_cliente

Um cliente. Não tem dados pessoais.

| Coluna                  | Tipo      | Descrição                                                           | Origem                                           |
| ----------------------- | --------- | ------------------------------------------------------------------- | ------------------------------------------------ |
| `cliente_chave`         | `VARCHAR` | Chave. Pseudônimo do cliente                                        | HMAC-SHA256 de `c.id`, calculado na ingestão     |
| `data_cadastro`         | `DATE`    | Dia do cadastro                                                     | `c.criado_em`                                    |
| `data_primeira_reserva` | `DATE`    | Dia da primeira reserva realizada                                   | Menor `data_reserva` entre as realizadas         |
| `data_segunda_reserva`  | `DATE`    | Dia da segunda reserva realizada, em outro dia. Vazia se não houver | Segunda menor `data_reserva` entre as realizadas |
| `mes_da_coorte`         | `DATE`    | Primeiro dia do mês da primeira reserva realizada                   | `date_trunc('month', data_primeira_reserva)`     |
| `reservas_realizadas`   | `INTEGER` | Quantas reservas realizadas o cliente tem                           | Contagem em `fct_reservas`                       |

## fct_reservas

Uma linha por reserva, com o estado atual e as datas de cada etapa.

| Coluna                               | Tipo            | Descrição                                                                            | Origem                                                     |
| ------------------------------------ | --------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| `reserva_id`                         | `INTEGER`       | Chave. Id da reserva na API                                                          | `r.id`                                                     |
| `cliente_chave`                      | `VARCHAR`       | Quem reservou                                                                        | Pseudônimo de `r.cliente_id`                               |
| `data_reserva`                       | `DATE`          | Dia da reserva                                                                       | Dia de `r.data_hora` no fuso do restaurante                |
| `horario`                            | `VARCHAR`       | Horário da reserva                                                                   | Hora e minuto de `r.data_hora` no fuso do restaurante      |
| `inicio_reserva`                     | `TIMESTAMPTZ`   | Instante da reserva                                                                  | `r.data_hora`                                              |
| `numero_pessoas`                     | `INTEGER`       | De 1 a 20                                                                            | `r.numero_pessoas`                                         |
| `status_atual`                       | `VARCHAR`       | `pendente`, `confirmada` ou `cancelada`                                              | `r.status`                                                 |
| `foi_cancelada`                      | `BOOLEAN`       | O status atual é `cancelada`                                                         | `r.status`                                                 |
| `foi_realizada`                      | `BOOLEAN`       | Não cancelada e com data até a data de referência                                    | Regra de [metricas.md](metricas.md#convenções)             |
| `criada_em`                          | `TIMESTAMPTZ`   | Quando a reserva foi feita                                                           | `r.criado_em`                                              |
| `data_criacao`                       | `DATE`          | Dia em que a reserva foi feita                                                       | Dia de `r.criado_em` no fuso do restaurante                |
| `dias_de_antecedencia`               | `INTEGER`       | Dias entre fazer a reserva e o dia dela                                              | `data_reserva - data_criacao`                              |
| `confirmada_em`                      | `TIMESTAMPTZ`   | Quando foi confirmada. Vazia se nunca foi                                            | Primeiro evento com `e.status_novo = 'confirmada'`         |
| `horas_ate_confirmacao`              | `DECIMAL(10,2)` | Horas entre criar e confirmar                                                        | `confirmada_em - criada_em`                                |
| `cancelada_em`                       | `TIMESTAMPTZ`   | Quando foi cancelada. Vazia se não foi                                               | Evento com `e.status_novo = 'cancelada'`                   |
| `cancelada_por`                      | `VARCHAR`       | `cliente` ou `admin`. Vazia se não foi cancelada                                     | `e.autor` do evento de cancelamento                        |
| `horas_entre_cancelamento_e_reserva` | `DECIMAL(10,2)` | Horas entre cancelar e o início da reserva. Negativa se cancelada depois do horário  | `inicio_reserva - cancelada_em`                            |
| `historico_completo`                 | `BOOLEAN`       | O histórico começa na criação. Falso para reservas anteriores ao registro de eventos | O primeiro evento da reserva não tem `e.autor = 'sistema'` |
| `atualizado_em`                      | `TIMESTAMPTZ`   | Última alteração na origem                                                           | `r.atualizado_em`                                          |

## fct_eventos_reserva

Uma linha por criação ou mudança de status. Só recebe linhas novas.

| Coluna                   | Tipo            | Descrição                                                  | Origem                                        |
| ------------------------ | --------------- | ---------------------------------------------------------- | --------------------------------------------- |
| `evento_id`              | `BIGINT`        | Chave                                                      | `e.id`                                        |
| `reserva_id`             | `INTEGER`       | A reserva                                                  | `e.reserva_id`                                |
| `cliente_chave`          | `VARCHAR`       | O cliente da reserva                                       | Pseudônimo de `r.cliente_id`                  |
| `ocorrido_em`            | `TIMESTAMPTZ`   | Quando aconteceu                                           | `e.ocorrido_em`                               |
| `data_evento`            | `DATE`          | Dia em que aconteceu                                       | Dia de `e.ocorrido_em` no fuso do restaurante |
| `status_anterior`        | `VARCHAR`       | Vazio na criação                                           | `e.status_anterior`                           |
| `status_novo`            | `VARCHAR`       | `pendente`, `confirmada` ou `cancelada`                    | `e.status_novo`                               |
| `autor`                  | `VARCHAR`       | `cliente`, `admin`, ou `sistema` nos eventos reconstruídos | `e.autor`                                     |
| `horas_antes_da_reserva` | `DECIMAL(10,2)` | Horas entre o evento e o início da reserva                 | `r.data_hora - e.ocorrido_em`                 |
| `data_ingestao`          | `DATE`          | Dia, em UTC, da ingestão que trouxe o evento               | Partição do arquivo no lago                   |

## fct_ocupacao_horario

Uma linha por horário de atendimento em cada dia em que o restaurante abre, do primeiro dia com reservas até a data de referência. Horários sem reserva aparecem com zero.

| Coluna             | Tipo           | Descrição                                                                                                                               | Origem                             |
| ------------------ | -------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `data`             | `DATE`         | Chave, com `horario`                                                                                                                    | `dim_data` onde `restaurante_abre` |
| `horario`          | `VARCHAR`      | Chave, com `data`                                                                                                                       | Todos de `dim_horario`             |
| `reservas_ativas`  | `INTEGER`      | Reservas não canceladas no horário                                                                                                      | Contagem em `fct_reservas`         |
| `pessoas`          | `INTEGER`      | Soma de pessoas das reservas ativas                                                                                                     | Soma de `numero_pessoas`           |
| `capacidade`       | `INTEGER`      | Capacidade do horário                                                                                                                   | `dim_horario.capacidade`           |
| `taxa_de_ocupacao` | `DECIMAL(5,4)` | `reservas_ativas / capacidade`, para consulta rápida. Para somar períodos, use a fórmula de [metricas.md](metricas.md#taxa-de-ocupação) | Calculada                          |

## Testes de qualidade

Todos rodam no `dbt build`. Os do staging barram as tabelas finais quando falham; veja [Qualidade dos dados](../../dados/README.md#qualidade-dos-dados).

| Tabela                 | Teste                                                                                           | Onde                                                                             |
| ---------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Todas                  | Chaves únicas e não vazias                                                                      | `unique` e `not_null`, no staging e nas finais                                   |
| `fct_reservas`         | `cliente_chave`, `data_reserva` e `horario` existem nas dimensões                               | `relationships`, nas finais                                                      |
| `fct_reservas`         | `status_atual` é um dos três valores; `numero_pessoas` vai de 1 a 20                            | `status_da_reserva_valido` e `numero_de_pessoas_entre_1_e_20`, no staging        |
| `fct_reservas`         | Nenhuma reserva em dia em que o restaurante não abre                                            | `reservas_somente_em_dias_de_atendimento`, no staging                            |
| `fct_reservas`         | `cancelada_em` preenchida se, e somente se, a reserva foi cancelada e o histórico está completo | `cancelamento_datado_somente_se_cancelada`                                       |
| `fct_eventos_reserva`  | O último evento de cada reserva tem o mesmo status de `fct_reservas.status_atual`               | `ultimo_evento_igual_ao_status_atual`                                            |
| `fct_ocupacao_horario` | `reservas_ativas` nunca passa de `capacidade`                                                   | `horario_nao_passa_da_capacidade`, no staging, e `ocupacao_de_ate_100_por_cento` |
| `fct_ocupacao_horario` | Linhas = dias em que o restaurante abre × 13 horários                                           | `ocupacao_tem_todos_os_horarios` e `um_registro_por_dia_e_horario`               |
| Origem e destino       | Mesma quantidade de reservas na API e em `fct_reservas`                                         | `quantidades_iguais_a_origem`, no staging, e `reservas_finais_iguais_a_origem`   |
| Todas                  | Nenhuma coluna com nome, CPF, e-mail, telefone ou observações                                   | `sem_colunas_pessoais`                                                           |
| Ingestão               | A última ingestão bem-sucedida tem no máximo 26 horas                                           | `ingestao_recente`, no staging                                                   |
