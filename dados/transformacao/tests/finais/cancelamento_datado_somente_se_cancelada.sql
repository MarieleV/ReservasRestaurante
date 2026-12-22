-- cancelada_em é preenchida se, e somente se, a reserva foi cancelada e o histórico está completo.
select reserva_id, status_atual, historico_completo, cancelada_em
from {{ ref('fct_reservas') }}
where (cancelada_em is not null) <> (foi_cancelada and historico_completo)
