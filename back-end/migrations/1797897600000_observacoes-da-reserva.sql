-- Up Migration

ALTER TABLE reservas ADD COLUMN observacoes VARCHAR(500);

-- Down Migration

ALTER TABLE reservas DROP COLUMN observacoes;
