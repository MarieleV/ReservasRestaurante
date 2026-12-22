import { z } from 'zod';

export const POR_PAGINA_PADRAO = 20;
export const POR_PAGINA_MAXIMO = 100;

const PAGINA_MAXIMA = 1_000_000;
const MENSAGEM_PAGINA = `Informe a página como um número inteiro de 1 a ${PAGINA_MAXIMA}.`;
const MENSAGEM_POR_PAGINA = `Informe de 1 a ${POR_PAGINA_MAXIMO} itens por página.`;

/** `?pagina=` e `?porPagina=`. Sem eles, vem a primeira página com 20 itens. */
export const paginacaoSchema = z.object({
  pagina: z.coerce
    .number(MENSAGEM_PAGINA)
    .int(MENSAGEM_PAGINA)
    .min(1, MENSAGEM_PAGINA)
    .max(PAGINA_MAXIMA, MENSAGEM_PAGINA)
    .default(1),
  porPagina: z.coerce
    .number(MENSAGEM_POR_PAGINA)
    .int(MENSAGEM_POR_PAGINA)
    .min(1, MENSAGEM_POR_PAGINA)
    .max(POR_PAGINA_MAXIMO, MENSAGEM_POR_PAGINA)
    .default(POR_PAGINA_PADRAO),
});

export type Paginacao = z.infer<typeof paginacaoSchema>;

/** Uma página de resultados. `total` conta todos os registros do filtro, não só os desta página. */
export interface Pagina<Item> extends Paginacao {
  itens: Item[];
  total: number;
}

/** LIMIT e OFFSET do SQL. */
export const limiteEDeslocamento = ({ pagina, porPagina }: Paginacao) => [porPagina, (pagina - 1) * porPagina];
