-- fct_reservas tem uma linha por reserva que o banco tinha na última ingestão.
select *
from (
    select
        (select reservas_na_origem from {{ ref('stg_ingestoes') }} where mais_recente) as na_origem,
        (select count(*) from {{ ref('fct_reservas') }}) as em_fct_reservas
)
where na_origem is null or na_origem <> em_fct_reservas
