-- 1. Qual é a ocupação por dia da semana e turno? Proporção = soma das reservas / soma da capacidade.
select
    d.dia_da_semana,
    d.nome_dia_da_semana,
    h.turno,
    sum(o.reservas_ativas) / sum(o.capacidade) as taxa_de_ocupacao
from fct_ocupacao_horario as o
join dim_data as d using (data)
join dim_horario as h using (horario)
group by all
order by d.dia_da_semana, h.turno
