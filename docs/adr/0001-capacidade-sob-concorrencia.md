# 1. Capacidade por horário sob concorrência

**Situação:** aceita em 21/12/2026

## Contexto

O restaurante aceita até 15 reservas por horário, e cada cliente pode ter uma reserva ativa por dia.

O caminho mais simples é contar as reservas e gravar se houver vaga. Com dois pedidos ao mesmo tempo, os dois contam 14, os dois gravam, e o horário fica com 16. O mesmo acontece com dois pedidos simultâneos do mesmo cliente.

## Opções comparadas

Experimento com 30 clientes disputando as 15 vagas de um horário, repetido 30 vezes, com 10 conexões e PostgreSQL 17 local:

| Opção                                 | Reservas aceitas | Transações por rodada | Tempo mediano |
| ------------------------------------- | ---------------- | --------------------- | ------------- |
| Sem proteção                          | 20 a 23          | 30                    | 52 ms         |
| Bloqueio por horário                  | 15               | 30                    | 185 ms        |
| `SERIALIZABLE`, repetindo em conflito | 15               | 162                   | 164 ms        |

Os tempos são de uma máquina de desenvolvimento e servem somente para comparar as opções.

Também foi considerada uma restrição no banco, com vagas numeradas de 1 a 15 e um índice único por horário e vaga. Ela dá a garantia mais forte, mas exige escolher uma vaga livre e tentar de novo quando outra pessoa a pega primeiro.

## Decisão

**Capacidade: bloqueio por horário.** Antes de contar, a transação pede `pg_advisory_xact_lock` com o horário da reserva. Quem disputa o mesmo horário espera a sua vez; horários diferentes não se atrapalham. O PostgreSQL libera o bloqueio no fim da transação, mesmo se a API cair.

**Uma reserva por dia: índice único parcial.** O índice considera o cliente e o dia no fuso do restaurante, e ignora as canceladas. Aqui a regra cabe inteira no banco, então não depende do código da API.

## Consequências

- Todo código que grava uma reserva ativa precisa passar por `reservaService`. Uma gravação feita direto no banco respeita a regra do dia, mas não a capacidade.
- O bloqueio vale para todas as instâncias da API, porque fica no banco. Ele dura uma única transação, então funciona com um pooler em modo transação.
- Pedidos para o mesmo horário são atendidos um por vez. Isso é suficiente para 15 vagas; para uma disputa muito maior, a opção das vagas numeradas deve ser reavaliada.
- O bloqueio depende do nível de isolamento `READ COMMITTED`, o padrão do PostgreSQL, em que a contagem feita depois da espera enxerga o que as outras transações gravaram.

A garantia é verificada em `back-end/test/concorrencia.test.ts`.
