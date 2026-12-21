import express from 'express';
import authRoutes from './modules/auth/authRoutes.ts';
import clienteRoutes from './modules/clientes/clienteRoutes.ts';
import reservaRoutes from './modules/reservas/reservaRoutes.ts';
import usuarioRoutes from './modules/usuarios/usuarioRoutes.ts';
import errorMiddleware from './middlewares/errorMiddleware.ts';
import HttpError from './errors/HttpError.ts';

const app = express();

app.disable('x-powered-by');
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/clientes', clienteRoutes);
app.use('/api/reservas', reservaRoutes);
app.use('/api/usuarios', usuarioRoutes);

app.use(() => {
  throw new HttpError(404, 'Rota não encontrada.');
});
app.use(errorMiddleware);

export default app;
