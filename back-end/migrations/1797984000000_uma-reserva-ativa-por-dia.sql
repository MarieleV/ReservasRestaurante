-- Up Migration

-- O dia é o do calendário do restaurante. Se já houver duplicidades, a migration falha sem alterar nada.
CREATE UNIQUE INDEX reservas_uma_ativa_por_dia
  ON reservas (cliente_id, ((data_hora AT TIME ZONE 'America/Sao_Paulo')::date))
  WHERE status <> 'cancelada';

-- Down Migration

DROP INDEX reservas_uma_ativa_por_dia;
