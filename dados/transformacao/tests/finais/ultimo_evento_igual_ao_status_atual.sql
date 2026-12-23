-- O status atual de cada reserva é o do seu último evento.
with ultimo as (
    select reserva_id, arg_max(status_novo, (ocorrido_em, evento_id)) as status_do_ultimo_evento
    from {{ ref('fct_eventos_reserva') }}
    group by reserva_id
)

select r.reserva_id, r.status_atual, u.status_do_ultimo_evento
from {{ ref('fct_reservas') }} as r
left join ultimo as u using (reserva_id)
where u.status_do_ultimo_evento is distinct from r.status_atual
