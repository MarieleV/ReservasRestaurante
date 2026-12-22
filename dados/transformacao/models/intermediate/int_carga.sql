-- A carga que alimenta as tabelas finais: a última ingestão bem-sucedida e a data de referência.
--
-- Todas as tabelas finais dependem deste modelo, e ele depende de todo o staging. Isso importa porque
-- o dbt build só pula um modelo, depois de um teste que falhou, se o modelo depender de todos os
-- modelos que o teste lê. Passando por aqui, a falha de qualquer regra do staging pula todas as finais.
-- depends_on: {{ ref('stg_clientes') }}, {{ ref('stg_reservas') }}, {{ ref('stg_reservas_eventos') }}
select
    execucao,
    inicio as ingerido_em,
    {% if var('data_de_referencia') -%}
        date '{{ var("data_de_referencia") }}'
    {%- else -%}
        {{ dia_local('inicio') }}
    {%- endif %} as data_de_referencia
from {{ ref('stg_ingestoes') }}
where mais_recente
