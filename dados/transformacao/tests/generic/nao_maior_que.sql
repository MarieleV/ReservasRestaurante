{% test nao_maior_que(model, column_name, limite) %}
-- As linhas em que a coluna passa do limite, que é outra coluna ou um número.
select *
from {{ model }}
where {{ column_name }} > {{ limite }}
{% endtest %}
