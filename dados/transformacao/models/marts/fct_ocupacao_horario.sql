-- Todos os horários de todos os dias em que o restaurante abre, do primeiro dia com reservas até a
-- data de referência. Horários sem reserva entram com zero: sem eles, a ocupação média sairia alta demais.
with dias as (
    select data
    from {{ ref('dim_data') }}
    where restaurante_abre
        and data between (select min(data_reserva) from {{ ref('fct_reservas') }}) and {{ data_de_referencia() }}
),

ativas as (
    select
        data_reserva as data,
        horario,
        count(*) as reservas_ativas,
        sum(numero_pessoas) as pessoas
    from {{ ref('fct_reservas') }}
    where not foi_cancelada
    group by all
)

select
    d.data,
    h.horario,
    coalesce(a.reservas_ativas, 0)::integer as reservas_ativas,
    coalesce(a.pessoas, 0)::integer as pessoas,
    h.capacidade,
    cast(coalesce(a.reservas_ativas, 0) / h.capacidade as decimal(5, 4)) as taxa_de_ocupacao
from dias as d
cross join {{ ref('dim_horario') }} as h
left join ativas as a using (data, horario)
