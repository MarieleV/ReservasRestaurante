import express from 'express';
import type { Logger } from 'pino';
import HttpError from './errors/HttpError.ts';
import errorMiddleware from './middlewares/errorMiddleware.ts';
import { criarLogMiddleware } from './middlewares/logMiddleware.ts';
import authRoutes from './modules/auth/authRoutes.ts';
import clienteRoutes from './modules/clientes/clienteRoutes.ts';
import healthRoutes from './modules/health/healthRoutes.ts';
import reservaRoutes from './modules/reservas/reservaRoutes.ts';
import usuarioRoutes from './modules/usuarios/usuarioRoutes.ts';

export function criarApp(logger: Logger) {
  const app = express();

  app.disable('x-powered-by');
  app.use(criarLogMiddleware(logger));
  app.use(express.json());

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/clientes', clienteRoutes);
  app.use('/api/reservas', reservaRoutes);
  app.use('/api/usuarios', usuarioRoutes);

  app.use(() => {
    throw new HttpError(404, 'Rota não encontrada.');
  });
  app.use(errorMiddleware);

  return app;
}
