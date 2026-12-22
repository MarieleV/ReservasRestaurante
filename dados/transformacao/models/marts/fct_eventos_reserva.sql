{#-
    Incremental: cada execução processa só os eventos das ingestões a partir da última já processada.
    Um evento atrasado chega ao lago numa ingestão posterior, então entra também.
    A chave única troca, e não duplica, um evento que for processado de novo.
-#}
{{
    config(
        materialized='incremental',
        unique_key='evento_id',
        incremental_strategy='delete+insert',
        on_schema_change='fail',
        post_hook="delete from {{ this }} where cliente_chave not in (select cliente_chave from {{ ref('stg_clientes') }})"
    )
}}
-- O post_hook apaga os eventos de quem excluiu a conta: a ingestão já os removeu do lago.
-- depends_on: {{ ref('stg_clientes') }}
-- Como as demais tabelas finais, passa por int_carga: só é construída se todas as regras do staging passarem.
-- depends_on: {{ ref('int_carga') }}

select
    e.evento_id,
    e.reserva_id,
    e.cliente_chave,
    e.ocorrido_em,
    e.data_evento,
    e.status_anterior,
    e.status_novo,
    e.autor,
    {{ horas_entre('e.ocorrido_em', 'r.inicio_reserva') }} as horas_antes_da_reserva,
    e.data_ingestao
from {{ ref('stg_reservas_eventos') }} as e
inner join {{ ref('stg_reservas') }} as r using (reserva_id)
{% if is_incremental() %}
where e.data_ingestao >= (select coalesce(max(data_ingestao), date '1900-01-01') from {{ this }})
{% endif %}
