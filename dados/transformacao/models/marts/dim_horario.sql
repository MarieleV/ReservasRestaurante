select horario, hora, minuto, turno, ordem, capacidade
from {{ ref('horarios') }}
