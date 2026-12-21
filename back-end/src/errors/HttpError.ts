/** Campo recusado na validação e o motivo. */
export interface CampoInvalido {
  campo: string;
  mensagem: string;
}

/** Erro esperado, cuja mensagem pode ser mostrada a quem chamou a API. */
class HttpError extends Error {
  readonly status: number;
  readonly campos?: CampoInvalido[];

  constructor(status: number, message: string, campos?: CampoInvalido[]) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.campos = campos;
  }
}

export default HttpError;
