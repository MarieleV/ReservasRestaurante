import db from '../../config/db.ts';

interface Perfis {
  administrador: boolean;
  clienteId: number | null;
}

/** Devolve `undefined` se o usuário não existir mais. */
export async function buscarPerfis(usuarioId: number): Promise<Perfis | undefined> {
  const { rows } = await db.query<Perfis>(
    `SELECT a.id IS NOT NULL AS administrador, c.id AS "clienteId"
     FROM usuarios u
     LEFT JOIN administradores a ON a.usuario_id = u.id
     LEFT JOIN clientes c ON c.usuario_id = u.id
     WHERE u.id = $1`,
    [usuarioId],
  );
  return rows[0];
}
