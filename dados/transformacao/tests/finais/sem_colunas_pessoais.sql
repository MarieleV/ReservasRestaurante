-- Nenhuma tabela do armazém tem coluna de dado pessoal.
-- depends_on: {{ ref('fct_reservas') }}, {{ ref('fct_eventos_reserva') }}, {{ ref('dim_cliente') }}
select table_schema, table_name, column_name
from information_schema.columns
where table_schema = 'main'
    and column_name in ('nome', 'cpf', 'email', 'telefone', 'observacoes', 'cliente_id', 'usuario_id', 'senha_hash')
