import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string('Informe o e-mail.').trim().toLowerCase().min(1, 'Informe o e-mail.'),
  senha: z.string('Informe a senha.').min(1, 'Informe a senha.'),
});

export type DadosLogin = z.infer<typeof loginSchema>;
