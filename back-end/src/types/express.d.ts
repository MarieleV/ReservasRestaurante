import type { UsuarioAutenticado } from '../modules/auth/usuarioAutenticado.ts';

declare global {
  namespace Express {
    interface Request {
      /** Preenchido por `autenticar`. Existe somente nas rotas protegidas. */
      usuario: UsuarioAutenticado;
    }
  }
}
