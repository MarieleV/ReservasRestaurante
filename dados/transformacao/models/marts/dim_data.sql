-- Do 1º de janeiro do primeiro ano com dados até 31 de dezembro do ano seguinte ao da referência.
with limites as (
    select
        date_trunc('year', least(min(data_criacao), min(data_reserva)))::date as inicio,
        greatest(
            make_date(year({{ data_de_referencia() }}) + 1, 12, 31),
            max(data_reserva)
        ) as fim
    from {{ ref('stg_reservas') }}
),

dias as (
    select unnest(generate_series(inicio, fim, interval 1 day))::date as data
    from limites
)

select
    data,
    year(data)::integer as ano,
    quarter(data)::integer as trimestre,
    month(data)::integer as mes,
    [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ][month(data)] as nome_do_mes,
    weekofyear(data)::integer as semana_iso,
    isodow(data)::integer as dia_da_semana,
    [
        'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira',
        'Sexta-feira', 'Sábado', 'Domingo'
    ][isodow(data)] as nome_dia_da_semana,
    -- Segunda a sexta, como na API. Feriados não são conhecidos.
    isodow(data) <= 5 as restaurante_abre,
    -- Para quem lê só as tabelas finais saber até onde vai o passado, como o painel.
    data <= {{ data_de_referencia() }} as dia_passado
from dias
