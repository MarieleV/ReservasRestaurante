const express = require('express');
const authRoutes = require('./modules/auth/authRoutes');
const clienteRoutes = require('./modules/clientes/clienteRoutes');
const reservaRoutes = require('./modules/reservas/reservaRoutes');
const usuarioRoutes = require('./modules/usuarios/usuarioRoutes');
const errorMiddleware = require('./middlewares/errorMiddleware');
const HttpError = require('./errors/HttpError');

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

module.exports = app;
