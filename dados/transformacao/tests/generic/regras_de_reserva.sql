{#
    Regras que barram o pipeline. Cada uma é um teste genérico preso a um modelo de staging: quando
    falha, o dbt build pula tudo o que depende desse modelo, inclusive as tabelas finais.
    (Um teste avulso que lê vários modelos não fica preso a nenhum, e a falha dele não pula nada.)
#}

{% test somente_dias_de_atendimento(model, column_name) %}
-- O restaurante abre de segunda (1) a sexta (5). Devolve as linhas marcadas em outros dias.
select *, isodow({{ column_name }}) as dia_da_semana
from {{ model }}
where isodow({{ column_name }}) > 5
{% endtest %}

{% test nao_passa_da_capacidade(model, horarios) %}
-- Ocupação de até 100%: as reservas ativas de um horário não passam da capacidade dele.
-- Devolve os horários lotados demais e as reservas que estão neles.
select
    r.data_reserva,
    r.horario,
    count(*) as reservas_ativas,
    h.capacidade,
    list(r.reserva_id order by r.reserva_id) as reservas
from {{ model }} as r
inner join {{ horarios }} as h using (horario)
where r.status <> 'cancelada'
group by r.data_reserva, r.horario, h.capacidade
having count(*) > h.capacidade
{% endtest %}

{% test uma_ativa_por_cliente_por_dia(model) %}
-- Como na API, um cliente tem no máximo uma reserva não cancelada por dia.
select
    cliente_chave,
    data_reserva,
    count(*) as reservas_ativas,
    list(reserva_id order by reserva_id) as reservas
from {{ model }}
where status <> 'cancelada'
group by cliente_chave, data_reserva
having count(*) > 1
{% endtest %}

{% test quantidades_iguais_a_origem(model, clientes, reservas, eventos) %}
-- O lago tem uma linha por cliente, reserva e evento que o banco tinha na última ingestão.
-- Sem nenhuma ingestão bem-sucedida, as quantidades da origem ficam vazias e o teste falha.
with origem as (
    select * from {{ model }} where mais_recente
),

comparacao as (
    select 'clientes' as tabela, (select clientes_na_origem from origem) as na_origem,
        (select count(*) from {{ clientes }}) as no_destino
    union all
    select 'reservas', (select reservas_na_origem from origem), (select count(*) from {{ reservas }})
    union all
    select 'reservas_eventos', (select eventos_na_origem from origem), (select count(*) from {{ eventos }})
)

select tabela, na_origem, no_destino, no_destino - na_origem as diferenca
from comparacao
where na_origem is null or no_destino <> na_origem
{% endtest %}

{% test ingestao_recente(model, horas_aceitas) %}
-- Os dados estão atualizados: a última ingestão bem-sucedida tem no máximo `horas_aceitas` horas.
-- Sem nenhuma ingestão, o teste também falha.
with ultima as (
    select execucao, inicio from {{ model }} where mais_recente
)

select
    execucao,
    inicio as ultima_ingestao,
    round(epoch(current_timestamp - inicio) / 3600, 1) as horas_desde_a_ingestao,
    {{ horas_aceitas }} as horas_aceitas
from ultima
where current_timestamp - inicio > to_hours({{ horas_aceitas }})
union all
select null, null, null, {{ horas_aceitas }}
where not exists (select 1 from ultima)
{% endtest %}
