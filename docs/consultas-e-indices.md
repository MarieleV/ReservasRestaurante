# Consultas e índices

Medição feita em 21/12/2026, com `EXPLAIN ANALYZE` no PostgreSQL 17, para conferir se as listagens e a disponibilidade usam os índices.

## Cenário

- 81.536 reservas fictícias em dois anos de dias úteis, com até 15 por horário e uma por cliente em cada dia
- 5.000 clientes
- Consultas executadas como a API as envia, com parâmetros, e não com valores escritos no SQL

## Resultado

| Consulta                     | Índice usado                               | Tempo     |
| ---------------------------- | ------------------------------------------ | --------- |
| Lista do admin, página 1     | `reservas_data_hora_idx`                   | 1,0 ms    |
| Lista do admin, página 2.000 | `reservas_data_hora_idx`                   | 24 ms     |
| Lista do admin, um dia       | `reservas_data_hora_idx`, por intervalo    | 0,9 ms    |
| Lista de um cliente          | `reservas_cliente_id_idx`                  | 0,2 ms    |
| Total da lista, um dia       | `reservas_data_hora_idx`, somente o índice | 0,1 ms    |
| Total da lista, sem filtro   | Varredura de um índice inteiro             | 14 ms     |
| Disponibilidade de um dia    | `reservas_data_hora_idx`, 13 buscas        | 0,3 ms    |
| Lista de clientes            | Nenhum, ordena os 5.000                    | 4 a 11 ms |

Os índices que já existiam bastaram. Nenhum foi criado.

## O que a medição mudou

**A página 2.000 levava 933 ms.** O nome do cliente era buscado para cada uma das 40 mil reservas puladas pelo `OFFSET`, e não só para as 20 devolvidas. A consulta agora escolhe a página primeiro e só depois busca os nomes. O tempo caiu para 24 ms. A lista de clientes tinha o mesmo problema com a contagem de reservas e recebeu a mesma correção.

**O filtro por dia usa um intervalo.** A data pedida vira `data_hora >= início do dia AND data_hora < início do dia seguinte`, calculados no fuso do restaurante. Converter a coluna, como em `(data_hora AT TIME ZONE ...)::date = $1`, impediria o uso do índice.

## Limites conhecidos

- **Páginas muito distantes ficam mais lentas**, porque o `OFFSET` percorre as reservas anteriores. Se isso virar um problema, a solução é paginar por cursor, continuando a partir da última data e do último id vistos.
- **O total sem filtro conta todas as reservas.** Cresce com a tabela; com 81 mil, leva 14 ms.
- **A lista de clientes ordena todos pelo nome.** Com 5.000 clientes, leva até 11 ms. Um índice só ajudaria com muito mais clientes.
