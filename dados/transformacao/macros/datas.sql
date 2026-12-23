{# O dia de um instante no fuso do restaurante. Uma reserva às 22:00 pertence ao seu dia, embora em UTC já seja o seguinte. #}
{% macro dia_local(instante) -%}
    cast(timezone('America/Sao_Paulo', {{ instante }}) as date)
{%- endmacro %}

{% macro hora_local(instante) -%}
    strftime(timezone('America/Sao_Paulo', {{ instante }}), '%H:%M')
{%- endmacro %}

{#
    Último dia tratado como passado: a variável data_de_referencia, ou o dia da última ingestão
    bem-sucedida no fuso do restaurante. Vem de int_carga, o modelo por onde todas as tabelas finais passam.
#}
{% macro data_de_referencia() -%}
    (select data_de_referencia from {{ ref('int_carga') }})
{%- endmacro %}

{% macro horas_entre(inicio, fim) -%}
    cast(round(epoch({{ fim }} - {{ inicio }}) / 3600, 2) as decimal(10, 2))
{%- endmacro %}
