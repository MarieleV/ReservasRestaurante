// Insere dados fictícios. Pode ser executado mais de uma vez.
import bcrypt from 'bcrypt';
import type { PoolClient } from 'pg';
import env from '../src/config/env.ts';
import db from '../src/config/db.ts';
import { mensagemDoErro } from '../src/errors/mensagemDoErro.ts';

const USUARIOS = [
  {
    nome: 'Administração',
    email: 'admin@nobre.com',
    telefone: null,
    cpf: '00000000191',
    senha: 'admin123',
    cargo: 'Gerente',
  },
  { nome: 'Ana Lima', email: 'ana@email.com', telefone: '11990012345', cpf: '12345678909', senha: '123456' },
  { nome: 'Bruno Mendes', email: 'bruno@email.com', telefone: '21987654321', cpf: '98765432100', senha: '123456' },
  { nome: 'Carla Souza', email: 'carla@email.com', telefone: '31977778888', cpf: '11122233396', senha: '123456' },
];

const RESERVAS = [
  { email: 'ana@email.com', hora: '19:30', pessoas: 2, status: 'confirmada' },
  { email: 'bruno@email.com', hora: '20:00', pessoas: 4, status: 'pendente' },
  { email: 'carla@email.com', hora: '12:30', pessoas: 3, status: 'pendente' },
];

// As senhas acima são públicas: nunca devem chegar a um banco acessível pela internet.
function exigirBancoLocal() {
  const { hostname } = new URL(env.database.connectionString);
  if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(hostname)) {
    throw new Error('O seed só pode ser executado em um banco local.');
  }
}

async function inserirUsuarios(client: PoolClient) {
  for (const u of USUARIOS) {
    const { rows } = await client.query(
      `INSERT INTO usuarios (nome, email, telefone, cpf, senha_hash) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING RETURNING id`,
      [u.nome, u.email, u.telefone, u.cpf, await bcrypt.hash(u.senha, 10)],
    );
    if (rows.length === 0) continue;
    if (u.cargo) {
      await client.query('INSERT INTO administradores (usuario_id, cargo) VALUES ($1, $2)', [rows[0].id, u.cargo]);
    } else {
      await client.query('INSERT INTO clientes (usuario_id) VALUES ($1)', [rows[0].id]);
    }
  }
}

async function inserirReservas(client: PoolClient) {
  const { rows } = await client.query('SELECT 1 FROM reservas LIMIT 1');
  if (rows.length > 0) return;
  for (const r of RESERVAS) {
    // Primeiro dia útil a partir de daqui a uma semana, no horário do restaurante.
    await client.query(
      `INSERT INTO reservas (cliente_id, numero_pessoas, status, data_hora)
       SELECT c.id, $2, $3, (
         SELECT (dia::date + $4::time) AT TIME ZONE 'America/Sao_Paulo'
         FROM generate_series(current_date + 7, current_date + 10, interval '1 day') AS dia
         WHERE extract(isodow FROM dia) < 6
         ORDER BY dia LIMIT 1
       )
       FROM clientes c JOIN usuarios u ON u.id = c.usuario_id
       WHERE u.email = $1`,
      [r.email, r.pessoas, r.status, r.hora],
    );
  }

  // O mesmo histórico que a API grava: o cliente cria e o restaurante confirma.
  await client.query(
    `INSERT INTO reservas_eventos (reserva_id, status_anterior, status_novo, autor)
     SELECT id, NULL, 'pendente', 'cliente' FROM reservas
     UNION ALL
     SELECT id, 'pendente', status, 'admin' FROM reservas WHERE status <> 'pendente'`,
  );
}

async function seed() {
  exigirBancoLocal();
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await inserirUsuarios(client);
    await inserirReservas(client);
    await client.query('COMMIT');
    console.log('Dados fictícios prontos.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

seed()
  .catch((err) => {
    console.error('Falha no seed:', mensagemDoErro(err));
    process.exitCode = 1;
  })
  .finally(() => db.end());
