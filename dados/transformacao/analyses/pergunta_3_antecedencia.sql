-- 3. Com quantos dias de antecedência os clientes reservam?
select
    case
        when dias_de_antecedencia = 0 then '1. No mesmo dia'
        when dias_de_antecedencia <= 2 then '2. De 1 a 2 dias'
        when dias_de_antecedencia <= 7 then '3. De 3 a 7 dias'
        when dias_de_antecedencia <= 30 then '4. De 8 a 30 dias'
        else '5. Mais de 30 dias'
    end as faixa,
    count(*) as reservas,
    count(*) / sum(count(*)) over () as proporcao
from fct_reservas
group by faixa
order by faixa
