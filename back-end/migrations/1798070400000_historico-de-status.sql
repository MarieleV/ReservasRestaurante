-- Up Migration

-- Data da última alteração, para a ingestão buscar só o que mudou.
-- now() é o início da transação: quem lê por esta coluna deve reler uma pequena janela anterior.
CREATE FUNCTION registrar_atualizacao() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.atualizado_em := now();
  RETURN NEW;
END;
$$;

-- Nas linhas que já existem, a data da última alteração é desconhecida; vale a da criação.
ALTER TABLE usuarios ADD COLUMN atualizado_em TIMESTAMPTZ;
ALTER TABLE clientes ADD COLUMN atualizado_em TIMESTAMPTZ;
ALTER TABLE reservas ADD COLUMN atualizado_em TIMESTAMPTZ;
UPDATE usuarios SET atualizado_em = criado_em;
UPDATE clientes SET atualizado_em = criado_em;
UPDATE reservas SET atualizado_em = criado_em;
ALTER TABLE usuarios ALTER COLUMN atualizado_em SET NOT NULL, ALTER COLUMN atualizado_em SET DEFAULT now();
ALTER TABLE clientes ALTER COLUMN atualizado_em SET NOT NULL, ALTER COLUMN atualizado_em SET DEFAULT now();
ALTER TABLE reservas ALTER COLUMN atualizado_em SET NOT NULL, ALTER COLUMN atualizado_em SET DEFAULT now();

-- WHEN: um UPDATE que não muda nada não conta como alteração.
CREATE TRIGGER usuarios_atualizado_em BEFORE UPDATE ON usuarios
  FOR EACH ROW WHEN (OLD IS DISTINCT FROM NEW) EXECUTE FUNCTION registrar_atualizacao();
CREATE TRIGGER clientes_atualizado_em BEFORE UPDATE ON clientes
  FOR EACH ROW WHEN (OLD IS DISTINCT FROM NEW) EXECUTE FUNCTION registrar_atualizacao();
CREATE TRIGGER reservas_atualizado_em BEFORE UPDATE ON reservas
  FOR EACH ROW WHEN (OLD IS DISTINCT FROM NEW) EXECUTE FUNCTION registrar_atualizacao();

CREATE INDEX reservas_atualizado_em_idx ON reservas (atualizado_em);

-- Uma linha por criação ou mudança de status. Na criação, status_anterior fica vazio.
-- autor: quem fez a mudança. "sistema" marca os eventos reconstruídos por esta migration.
CREATE TABLE reservas_eventos (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reserva_id INTEGER NOT NULL REFERENCES reservas (id) ON DELETE CASCADE,
  status_anterior VARCHAR(20) CHECK (status_anterior IN ('pendente', 'confirmada', 'cancelada')),
  status_novo VARCHAR(20) NOT NULL CHECK (status_novo IN ('pendente', 'confirmada', 'cancelada')),
  autor VARCHAR(10) NOT NULL CHECK (autor IN ('cliente', 'admin', 'sistema')),
  ocorrido_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT reservas_eventos_muda_status CHECK (status_anterior IS DISTINCT FROM status_novo)
);

CREATE INDEX reservas_eventos_reserva_id_idx ON reservas_eventos (reserva_id);
CREATE INDEX reservas_eventos_ocorrido_em_idx ON reservas_eventos (ocorrido_em);

-- O histórico só recebe inserções. Um evento sai somente junto com a reserva,
-- o que acontece quando a conta do cliente é excluída.
CREATE FUNCTION impedir_alteracao_do_historico() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM reservas WHERE id = OLD.reserva_id) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'O histórico de reservas não pode ser alterado.';
END;
$$;

CREATE TRIGGER reservas_eventos_somente_insercao BEFORE UPDATE OR DELETE ON reservas_eventos
  FOR EACH ROW EXECUTE FUNCTION impedir_alteracao_do_historico();

-- O passado não foi registrado: cada reserva recebe um evento com o status atual, na data da criação.
INSERT INTO reservas_eventos (reserva_id, status_anterior, status_novo, autor, ocorrido_em)
SELECT id, NULL, status, 'sistema', criado_em FROM reservas ORDER BY id;

-- Down Migration

DROP TABLE reservas_eventos;
DROP FUNCTION impedir_alteracao_do_historico();
DROP INDEX reservas_atualizado_em_idx;
DROP TRIGGER reservas_atualizado_em ON reservas;
DROP TRIGGER clientes_atualizado_em ON clientes;
DROP TRIGGER usuarios_atualizado_em ON usuarios;
ALTER TABLE reservas DROP COLUMN atualizado_em;
ALTER TABLE clientes DROP COLUMN atualizado_em;
ALTER TABLE usuarios DROP COLUMN atualizado_em;
DROP FUNCTION registrar_atualizacao();
