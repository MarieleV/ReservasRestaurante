-- A versão mais recente de cada reserva, com o dia e o horário no fuso do restaurante.
select
    id as reserva_id,
    cliente_chave,
    numero_pessoas,
    data_hora as inicio_reserva,
    {{ dia_local('data_hora') }} as data_reserva,
    {{ hora_local('data_hora') }} as horario,
    status,
    criado_em,
    {{ dia_local('criado_em') }} as data_criacao,
    atualizado_em
from {{ source('lago', 'reservas') }}
qualify row_number() over (partition by id order by atualizado_em desc) = 1
