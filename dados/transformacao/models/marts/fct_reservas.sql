-- Uma linha por reserva, com o estado atual e o momento de cada etapa, tirado dos eventos.
with reservas as (
    select * from {{ ref('stg_reservas') }}
),

etapas as (
    select
        reserva_id,
        -- Reservas anteriores ao registro de eventos começam com um evento do sistema.
        coalesce(arg_min(autor, (ocorrido_em, evento_id)) <> 'sistema', false) as historico_completo,
        min(ocorrido_em) filter (where status_novo = 'confirmada') as confirmada_em,
        min(ocorrido_em) filter (where status_novo = 'cancelada') as cancelada_em,
        arg_min(autor, ocorrido_em) filter (where status_novo = 'cancelada') as cancelada_por
    from {{ ref('stg_reservas_eventos') }}
    group by reserva_id
),

completas as (
    -- Sem o histórico completo, as datas das etapas são desconhecidas.
    select
        reserva_id,
        historico_completo,
        case when historico_completo then confirmada_em end as confirmada_em,
        case when historico_completo then cancelada_em end as cancelada_em,
        case when historico_completo then cancelada_por end as cancelada_por
    from etapas
)

select
    r.reserva_id,
    r.cliente_chave,
    r.data_reserva,
    r.horario,
    r.inicio_reserva,
    r.numero_pessoas,
    r.status as status_atual,
    r.status = 'cancelada' as foi_cancelada,
    -- O sistema não registra comparecimento: não cancelada e com data passada conta como realizada.
    r.status <> 'cancelada' and r.data_reserva <= {{ data_de_referencia() }} as foi_realizada,
    r.criado_em as criada_em,
    r.data_criacao,
    (r.data_reserva - r.data_criacao)::integer as dias_de_antecedencia,
    c.confirmada_em,
    {{ horas_entre('r.criado_em', 'c.confirmada_em') }} as horas_ate_confirmacao,
    case when r.status = 'cancelada' then c.cancelada_em end as cancelada_em,
    case when r.status = 'cancelada' then c.cancelada_por end as cancelada_por,
    case
        when r.status = 'cancelada' then {{ horas_entre('c.cancelada_em', 'r.inicio_reserva') }}
    end as horas_entre_cancelamento_e_reserva,
    coalesce(c.historico_completo, false) as historico_completo,
    r.atualizado_em
from reservas as r
left join completas as c using (reserva_id)
