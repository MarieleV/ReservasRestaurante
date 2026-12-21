/** Erro esperado, cuja mensagem pode ser mostrada a quem chamou a API. */
class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

export default HttpError;
