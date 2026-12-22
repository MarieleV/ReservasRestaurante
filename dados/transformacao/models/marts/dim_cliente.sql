-- A primeira e a segunda reserva realizadas, em dias diferentes, para medir o retorno.
with realizadas as (
    select cliente_chave, data_reserva
    from {{ ref('fct_reservas') }}
    where foi_realizada
),

dias as (
    select
        cliente_chave,
        data_reserva,
        row_number() over (partition by cliente_chave order by data_reserva) as ordem
    -- O banco já impede duas reservas ativas no mesmo dia; o distinct garante a regra mesmo assim.
    from (select distinct cliente_chave, data_reserva from realizadas)
),

resumo as (
    select
        cliente_chave,
        min(data_reserva) filter (where ordem = 1) as data_primeira_reserva,
        min(data_reserva) filter (where ordem = 2) as data_segunda_reserva
    from dias
    group by cliente_chave
),

contagem as (
    select cliente_chave, count(*) as reservas_realizadas
    from realizadas
    group by cliente_chave
)

select
    c.cliente_chave,
    {{ dia_local('c.criado_em') }} as data_cadastro,
    r.data_primeira_reserva,
    r.data_segunda_reserva,
    date_trunc('month', r.data_primeira_reserva)::date as mes_da_coorte,
    coalesce(n.reservas_realizadas, 0)::integer as reservas_realizadas
from {{ ref('stg_clientes') }} as c
left join resumo as r using (cliente_chave)
left join contagem as n using (cliente_chave)
