{% test combinacao_unica(model, colunas) %}
-- As combinações repetidas e quantas vezes aparecem.
select {{ colunas | join(', ') }}, count(*) as repeticoes
from {{ model }}
group by {{ colunas | join(', ') }}
having count(*) > 1
{% endtest %}
