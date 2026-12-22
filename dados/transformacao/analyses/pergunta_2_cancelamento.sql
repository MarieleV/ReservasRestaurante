-- 2. Qual é a taxa de cancelamento, e com que antecedência ela acontece?
select
    avg(foi_cancelada::integer) as taxa_de_cancelamento,
    median(horas_entre_cancelamento_e_reserva) filter (where foi_cancelada and historico_completo)
        as mediana_horas_antes_do_horario,
    avg((cancelada_por = 'cliente')::integer) filter (where foi_cancelada) as parte_cancelada_pelo_cliente
from fct_reservas
