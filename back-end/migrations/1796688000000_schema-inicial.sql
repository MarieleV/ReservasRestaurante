-- Up Migration

CREATE TABLE usuarios (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome VARCHAR(100) NOT NULL,
  cpf CHAR(11) NOT NULL CONSTRAINT usuarios_cpf_unico UNIQUE,
  email VARCHAR(100) NOT NULL CONSTRAINT usuarios_email_unico UNIQUE,
  telefone VARCHAR(20),
  senha_hash VARCHAR(255) NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE clientes (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id INTEGER NOT NULL UNIQUE REFERENCES usuarios (id) ON DELETE CASCADE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE administradores (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id INTEGER NOT NULL UNIQUE REFERENCES usuarios (id) ON DELETE CASCADE,
  cargo VARCHAR(50) NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE reservas (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cliente_id INTEGER NOT NULL REFERENCES clientes (id) ON DELETE CASCADE,
  numero_pessoas INTEGER NOT NULL CHECK (numero_pessoas > 0),
  data_hora TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'confirmada', 'cancelada')),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX reservas_cliente_id_idx ON reservas (cliente_id);
CREATE INDEX reservas_data_hora_idx ON reservas (data_hora);

-- Down Migration

DROP TABLE reservas;
DROP TABLE administradores;
DROP TABLE clientes;
DROP TABLE usuarios;
