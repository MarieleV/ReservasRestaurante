# Modelo de dados analítico

O sistema de reservas guarda o estado atual de cada reserva. A camada analítica responde a perguntas sobre o passado: quanto o salão encheu, quem cancela, com que antecedência, quem volta. Este documento define o que será construído nas próximas etapas: dados sintéticos, ingestão, transformação com dbt e painel.

## Perguntas de negócio

| #   | Pergunta                                                            | Métrica principal                                                                                                                   | Tabela                 | Colunas                                                                |
| --- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------- |
| 1   | Qual é a ocupação por dia e horário?                                | [Taxa de ocupação](metricas.md#taxa-de-ocupação)                                                                                    | `fct_ocupacao_horario` | `reservas_ativas`, `capacidade`, `data`, `horario`                     |
| 2   | Qual é a taxa de cancelamento, e com que antecedência ela acontece? | [Taxa de cancelamento](metricas.md#taxa-de-cancelamento) e [antecedência do cancelamento](metricas.md#antecedência-do-cancelamento) | `fct_reservas`         | `foi_cancelada`, `horas_entre_cancelamento_e_reserva`, `cancelada_por` |
| 3   | Com quantos dias de antecedência os clientes reservam?              | [Antecedência da reserva](metricas.md#antecedência-da-reserva)                                                                      | `fct_reservas`         | `dias_de_antecedencia`, `data_criacao`, `data_reserva`                 |
| 4   | Quantos clientes voltam?                                            | [Taxa de retorno em 90 dias](metricas.md#taxa-de-retorno-em-90-dias)                                                                | `dim_cliente`          | `data_primeira_reserva`, `data_segunda_reserva`, `mes_da_coorte`       |

As fórmulas estão em [metricas.md](metricas.md), e todas as colunas em [dicionario.md](dicionario.md).

## Diagrama

```mermaid
erDiagram
    dim_data ||--o{ fct_reservas : "data_reserva e data_criacao"
    dim_horario ||--o{ fct_reservas : horario
    dim_cliente ||--o{ fct_reservas : cliente_chave
    fct_reservas ||--o{ fct_eventos_reserva : reserva_id
    dim_data ||--o{ fct_eventos_reserva : data_evento
    dim_cliente ||--o{ fct_eventos_reserva : cliente_chave
    dim_data ||--o{ fct_ocupacao_horario : data
    dim_horario ||--o{ fct_ocupacao_horario : horario

    dim_data {
        date data PK
        integer dia_da_semana
        boolean restaurante_abre
    }
    dim_horario {
        varchar horario PK
        varchar turno
        integer capacidade
    }
    dim_cliente {
        varchar cliente_chave PK
        date data_cadastro
        date data_primeira_reserva
        date data_segunda_reserva
    }
    fct_reservas {
        integer reserva_id PK
        varchar cliente_chave FK
        date data_reserva FK
        varchar horario FK
        date data_criacao FK
        varchar status_atual
        integer dias_de_antecedencia
    }
    fct_eventos_reserva {
        bigint evento_id PK
        integer reserva_id FK
        date data_evento FK
        varchar status_novo
        varchar autor
    }
    fct_ocupacao_horario {
        date data PK
        varchar horario PK
        integer reservas_ativas
        integer capacidade
    }
```

## Granularidade

Cada tabela de fatos tem uma granularidade, ou seja, o que uma linha representa. Misturar granularidades é a causa mais comum de números errados, como contar a mesma reserva duas vezes.

| Tabela                 | Uma linha é                                                   | Tipo                                                           |
| ---------------------- | ------------------------------------------------------------- | -------------------------------------------------------------- |
| `fct_reservas`         | Uma reserva, com o estado atual e as datas de cada etapa      | Snapshot acumulado: a linha é atualizada quando a reserva muda |
| `fct_eventos_reserva`  | Uma criação ou mudança de status                              | Transação: só recebe linhas novas                              |
| `fct_ocupacao_horario` | Um horário de atendimento em um dia em que o restaurante abre | Snapshot periódico                                             |
| `dim_data`             | Um dia do calendário                                          | Dimensão                                                       |
| `dim_horario`          | Um horário de atendimento, como 19:30                         | Dimensão                                                       |
| `dim_cliente`          | Um cliente, identificado por uma chave pseudônima             | Dimensão                                                       |

## Decisões

**Ocupação parte de todos os horários, não só dos reservados.** Um horário sem nenhuma reserva não aparece em `fct_reservas`. Calcular a ocupação só com as reservas ignoraria os horários vazios e daria uma média alta demais. `fct_ocupacao_horario` cruza todos os dias em que o restaurante abre com todos os horários e preenche com zero onde não houve reserva.

**Duas tabelas de fatos para a mesma reserva.** `fct_reservas` responde "como está cada reserva" com uma linha por reserva. `fct_eventos_reserva` responde "o que aconteceu e quando", como a hora exata de um cancelamento. Uma só tabela obrigaria a escolher entre contar reservas sem duplicar e manter o histórico completo.

**`dim_data` é usada em dois papéis.** Em `fct_reservas`, a mesma dimensão descreve o dia da reserva e o dia em que ela foi feita. A antecedência é a diferença entre os dois.

**Datas no fuso do restaurante.** A origem guarda instantes em UTC. Toda coluna de data do modelo usa o dia em `America/Sao_Paulo`: uma reserva às 22:00 pertence ao dia dela, embora já seja o dia seguinte em UTC. É a mesma regra da API.

**Capacidade na dimensão de horário.** Hoje são 15 reservas em todo horário. Se a capacidade mudar um dia, `dim_horario` passa a guardar o período de validade de cada valor (dimensão de mudança lenta do tipo 2), para a ocupação do passado continuar correta.

## Dados pessoais

O modelo não tem nome, CPF, e-mail, telefone nem observações das reservas.

| Dado da origem                              | No modelo                                                                                           |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `usuarios.nome`, `cpf`, `email`, `telefone` | Descartados na ingestão                                                                             |
| `reservas.observacoes`                      | Descartadas na ingestão. São texto livre e podem conter dados pessoais, como "aniversário da Maria" |
| `clientes.id`                               | Substituído por `cliente_chave`, um HMAC-SHA256 do id com uma chave secreta                         |

**Por que HMAC, e não um hash simples:** os ids são números sequenciais. Com um hash comum, bastaria calcular o hash de 1, 2, 3 e assim por diante para descobrir o id original. Sem a chave secreta, isso não é possível.

## Limites conhecidos

- **Comparecimento não é registrado.** O sistema não sabe se o cliente apareceu. Uma reserva não cancelada cuja data já passou é tratada como realizada.
- **Feriados não são conhecidos.** `restaurante_abre` considera só o dia da semana.
- **O passado anterior ao histórico é incompleto.** As reservas criadas antes da tabela `reservas_eventos` têm um único evento, com autor `sistema` e o status da época da migração. Para elas, `historico_completo` é falso, e as datas de confirmação e de cancelamento ficam vazias.

## Pontos para as próximas etapas

- **Exclusões (D03).** Quando um cliente exclui a conta, as linhas dele somem da origem, e uma busca por `atualizado_em` nunca percebe isso. A ingestão compara os ids presentes na origem com os já ingeridos e remove os ausentes, como pede a LGPD. Veja a [ingestão](../../dados/README.md#ingestão-incremental).
- **Registros atrasados (D03).** `atualizado_em` marca o início da transação, que pode terminar depois. Por isso a ingestão relê 15 minutos antes da última marca d'água.
- **Volume (D02).** Os dados sintéticos devem cobrir dois anos, com horários vazios, horários lotados, cancelamentos em várias antecedências e clientes que voltam e que não voltam, para todas as métricas terem casos.
