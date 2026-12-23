-- 4. Quantos clientes voltam em até 90 dias? Só coortes com a janela de 90 dias completa.
select
    mes_da_coorte,
    count(*) as clientes,
    -- Sem segunda reserva, a comparação dá nulo: coalesce conta o cliente como "não voltou".
    avg(coalesce(data_segunda_reserva <= data_primeira_reserva + 90, false)::integer) as taxa_de_retorno_90_dias
from dim_cliente
where data_primeira_reserva <= current_date - 90
group by mes_da_coorte
order by mes_da_coorte
