-- As ingestões que terminaram bem, da mais recente para a mais antiga.
select
    execucao,
    inicio,
    na_origem.clientes as clientes_na_origem,
    na_origem.reservas as reservas_na_origem,
    na_origem.reservas_eventos as eventos_na_origem,
    row_number() over (order by inicio desc) = 1 as mais_recente
from {{ source('controle', 'execucoes') }}
where status = 'ok'
