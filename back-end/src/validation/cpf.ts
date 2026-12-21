const FORMATO = /^(\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/;

export const somenteNumeros = (texto: string) => texto.replace(/\D/g, '');

/** Calcula o dígito verificador da sequência: o décimo ou o décimo primeiro número do CPF. */
function digitoVerificador(numeros: string): number {
  const soma = [...numeros].reduce((total, n, i) => total + Number(n) * (numeros.length + 1 - i), 0);
  return ((soma * 10) % 11) % 10;
}

/** Aceita o CPF com ou sem pontuação e confere os dois dígitos verificadores. */
export function cpfValido(cpf: string): boolean {
  if (!FORMATO.test(cpf)) return false;
  const numeros = somenteNumeros(cpf);
  // Sequências como 111.111.111-11 passam na conta, mas não são CPFs reais.
  if (/^(\d)\1+$/.test(numeros)) return false;
  return [9, 10].every((n) => digitoVerificador(numeros.slice(0, n)) === Number(numeros[n]));
}
