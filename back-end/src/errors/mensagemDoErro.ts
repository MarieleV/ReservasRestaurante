/** Texto de um erro para o log. */
export const mensagemDoErro = (err: unknown): string => {
  if (!(err instanceof Error)) return String(err);
  // Falhas de conexão podem vir sem mensagem, só com o código.
  return err.message || ('code' in err ? String(err.code) : err.name);
};
