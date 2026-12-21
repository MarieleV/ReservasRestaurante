import { z } from 'zod';
import { pt } from 'zod/locales';
import HttpError from '../errors/HttpError.ts';

// Mensagens padrão em português, para os casos sem mensagem própria.
z.config(pt());

const ID_MAXIMO = 2_147_483_647; // limite do INTEGER no PostgreSQL

/** Parâmetro `:id` das rotas. */
export const parametroId = z.object({
  id: z
    .string()
    .regex(/^\d+$/, 'O id precisa ser um número inteiro.')
    .transform(Number)
    .pipe(z.int().min(1, 'O id precisa ser maior que zero.').max(ID_MAXIMO, 'O id é grande demais.')),
});

/** Devolve os dados já convertidos para o tipo do esquema ou lança um erro 400 com os campos recusados. */
export function validar<Esquema extends z.ZodType>(esquema: Esquema, dados: unknown): z.output<Esquema> {
  const resultado = esquema.safeParse(dados ?? {});
  if (resultado.success) return resultado.data;

  const campos = resultado.error.issues
    .filter((problema) => problema.path.length > 0)
    .map((problema) => ({ campo: problema.path.join('.'), mensagem: problema.message }));

  // Sem campo associado, o problema é do corpo inteiro.
  if (campos.length === 0) throw new HttpError(400, resultado.error.issues[0].message);
  throw new HttpError(400, 'Há dados inválidos na requisição.', campos);
}
