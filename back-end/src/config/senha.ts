import bcrypt from 'bcrypt';

export const CUSTO_HASH = 10;

export const gerarHash = (senha: string) => bcrypt.hash(senha, CUSTO_HASH);
