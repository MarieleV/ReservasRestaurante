{% test entre(model, column_name, minimo, maximo) %}
-- Os valores fora do intervalo, com a linha inteira para achar o registro.
select *
from {{ model }}
where {{ column_name }} not between {{ minimo }} and {{ maximo }}
{% endtest %}
