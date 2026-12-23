-- Um evento por id. Se o mesmo evento chegou mais de uma vez, fica a primeira ingestão.
select
    id as evento_id,
    reserva_id,
    cliente_chave,
    status_anterior,
    status_novo,
    autor,
    ocorrido_em,
    {{ dia_local('ocorrido_em') }} as data_evento,
    cast(data_ingestao as date) as data_ingestao
from {{ source('lago', 'reservas_eventos') }}
qualify row_number() over (partition by id order by data_ingestao) = 1
