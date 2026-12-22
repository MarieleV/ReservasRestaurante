-- Uma linha por horário de atendimento em cada dia em que o restaurante abre, sem lacunas.
-- Devolve os dias de atendimento sem os 13 horários e os dias que não deveriam estar lá.
with esperados as (
    select d.data, count(h.horario) as horarios_esperados
    from {{ ref('dim_data') }} as d
    cross join {{ ref('dim_horario') }} as h
    where d.restaurante_abre
        and d.data between (select min(data) from {{ ref('fct_ocupacao_horario') }})
        and (select max(data) from {{ ref('fct_ocupacao_horario') }})
    group by d.data
),

presentes as (
    select data, count(*) as horarios_presentes
    from {{ ref('fct_ocupacao_horario') }}
    group by data
)

select data, coalesce(e.horarios_esperados, 0) as horarios_esperados, coalesce(p.horarios_presentes, 0) as horarios_presentes
from esperados as e
full join presentes as p using (data)
where coalesce(e.horarios_esperados, 0) <> coalesce(p.horarios_presentes, 0)
