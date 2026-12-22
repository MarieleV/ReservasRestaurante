{# O dia de um instante no fuso do restaurante. Uma reserva às 22:00 pertence ao seu dia, embora em UTC já seja o seguinte. #}
{% macro dia_local(instante) -%}
    cast(timezone('America/Sao_Paulo', {{ instante }}) as date)
{%- endmacro %}

{% macro hora_local(instante) -%}
    strftime(timezone('America/Sao_Paulo', {{ instante }}), '%H:%M')
{%- endmacro %}

{# Último dia tratado como passado: a variável data_de_referencia, ou hoje no fuso do restaurante. #}
{% macro data_de_referencia() -%}
    {%- if var('data_de_referencia') -%}
        date '{{ var("data_de_referencia") }}'
    {%- else -%}
        {{ dia_local('current_timestamp') }}
    {%- endif -%}
{%- endmacro %}

{% macro horas_entre(inicio, fim) -%}
    cast(round(epoch({{ fim }} - {{ inicio }}) / 3600, 2) as decimal(10, 2))
{%- endmacro %}
