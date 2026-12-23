# Métricas

Cada métrica tem uma fórmula, um período e uma consulta de referência sobre as tabelas finais. O painel e os testes de qualidade devem usar exatamente estas definições.

## Convenções

- **Período:** salvo indicação, o filtro de período usa `data_reserva`, o dia em que a reserva acontece, e não o dia em que foi feita.
- **Data de referência:** o dia da última ingestão bem-sucedida, no fuso do restaurante. Pode ser fixada com a variável `data_de_referencia` do dbt. Reservas depois dela ainda não aconteceram. Nas tabelas finais, é o último dia com `dim_data.dia_passado`.
- **Reserva realizada:** não cancelada e com `data_reserva` até a data de referência. O sistema não registra comparecimento, então esta é a melhor aproximação.
- **Filtros do painel:** o período, pelo `data_reserva`, e os horários. Na taxa de retorno, o filtro de horário não se aplica, porque o cliente não tem horário, e o período escolhe as coortes pelo `data_primeira_reserva`.
- **Proporções:** soma do numerador dividida pela soma do denominador. A média de proporções de cada dia daria o mesmo peso a um dia vazio e a um dia cheio.

## Taxa de ocupação

Quanto da capacidade foi reservada.

```text
taxa de ocupação = Σ reservas_ativas / Σ capacidade
```

- **Tabela:** `fct_ocupacao_horario`, que tem uma linha para cada horário de cada dia em que o restaurante abre, inclusive os horários sem reserva
- **Recortes:** por dia da semana, por horário, por turno e por mês
- **Valores possíveis:** de 0% a 100%. A API impede passar de 100%, e o teste de qualidade da D05 confere isso.

```sql
SELECT h.turno, d.nome_dia_da_semana,
       sum(o.reservas_ativas) / sum(o.capacidade) AS taxa_de_ocupacao
FROM fct_ocupacao_horario o
JOIN dim_data d USING (data)
JOIN dim_horario h USING (horario)
WHERE o.data BETWEEN :inicio AND :fim
GROUP BY ALL;
```

## Taxa de cancelamento

Quantas reservas feitas acabaram canceladas.

```text
taxa de cancelamento = reservas com foi_cancelada / todas as reservas
```

- **Tabela:** `fct_reservas`
- **Recortes:** por quem cancelou (`cancelada_por`: cliente ou restaurante), por dia da semana e por horário

```sql
SELECT avg(foi_cancelada::int) AS taxa_de_cancelamento
FROM fct_reservas
WHERE data_reserva BETWEEN :inicio AND :fim;
```

## Antecedência do cancelamento

Quanto tempo antes do horário a reserva foi cancelada. Cancelar em cima da hora deixa a mesa vazia; cancelar com dias de folga dá tempo de outro cliente reservar.

```text
horas entre cancelamento e reserva = início da reserva − momento do cancelamento, em horas
```

- **Tabela:** `fct_reservas`, coluna `horas_entre_cancelamento_e_reserva`
- **Considera:** somente reservas canceladas com `historico_completo`, porque sem o histórico o momento do cancelamento é desconhecido
- **Apresentação:** mediana e distribuição por faixa

| Faixa                | Horas               |
| -------------------- | ------------------- |
| Depois do horário    | Menos de 0          |
| No mesmo dia         | De 0 a menos de 24  |
| De 1 a 3 dias antes  | De 24 a menos de 72 |
| Mais de 3 dias antes | 72 ou mais          |

```sql
SELECT median(horas_entre_cancelamento_e_reserva) AS mediana_em_horas
FROM fct_reservas
WHERE foi_cancelada AND historico_completo AND data_reserva BETWEEN :inicio AND :fim;
```

## Antecedência da reserva

Com quantos dias de antecedência o cliente reserva.

```text
dias de antecedência = data_reserva − data_criacao, em dias do calendário do restaurante
```

- **Tabela:** `fct_reservas`, coluna `dias_de_antecedencia`
- **Considera:** todas as reservas, inclusive as canceladas, porque a pergunta é sobre o momento de reservar
- **Apresentação:** mediana e distribuição por faixa: no mesmo dia (0), 1 a 2 dias, 3 a 7 dias, 8 a 30 dias e mais de 30 dias

```sql
SELECT median(dias_de_antecedencia) AS mediana_em_dias
FROM fct_reservas
WHERE data_reserva BETWEEN :inicio AND :fim;
```

## Taxa de retorno em 90 dias

Dos clientes que vieram pela primeira vez, quantos voltaram em até 90 dias.

```text
taxa de retorno = clientes com data_segunda_reserva ≤ data_primeira_reserva + 90
                  / clientes da coorte com a janela completa
```

- **Tabela:** `dim_cliente`
- **Coorte:** o mês da primeira reserva realizada, em `mes_da_coorte`
- **Janela completa:** só entram clientes cuja primeira reserva foi há pelo menos 90 dias da data de referência. Sem isso, os clientes recentes, que ainda não tiveram tempo de voltar, baixariam a taxa.
- **Reservas consideradas:** só as realizadas. Uma reserva cancelada não conta como visita.

```sql
SELECT mes_da_coorte,
       -- Sem segunda reserva, a comparação dá nulo: coalesce conta o cliente como "não voltou".
       avg(coalesce(data_segunda_reserva <= data_primeira_reserva + 90, false)::int) AS taxa_de_retorno_90_dias
FROM dim_cliente
WHERE data_primeira_reserva <= :data_de_referencia - 90
GROUP BY mes_da_coorte
ORDER BY mes_da_coorte;
```

## Tempo até a confirmação

Quanto tempo o restaurante leva para confirmar uma reserva. É uma métrica de apoio: uma reserva pendente por muito tempo deixa o cliente sem resposta.

```text
horas até a confirmação = momento da confirmação − momento da criação, em horas
```

- **Tabela:** `fct_reservas`, coluna `horas_ate_confirmacao`
- **Considera:** reservas confirmadas com `historico_completo`
- **Apresentação:** mediana e percentil 90
