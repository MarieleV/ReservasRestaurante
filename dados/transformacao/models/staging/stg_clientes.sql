-- A versão mais recente de cada cliente.
select
    cliente_chave,
    criado_em,
    atualizado_em
from {{ source('lago', 'clientes') }}
qualify row_number() over (partition by cliente_chave order by atualizado_em desc) = 1
