import express from 'express';
import { autenticar } from '../../middlewares/authMiddleware.ts';
import * as reservaController from './reservaController.ts';

const router = express.Router();

router.use(autenticar);

router.post('/', reservaController.criar);
router.get('/', reservaController.listar);
router.get('/disponibilidade', reservaController.disponibilidade);
router.put('/:id', reservaController.atualizar);
// DELETE cancela a reserva; ela continua gravada, com o histórico.
router.delete('/:id', reservaController.cancelar);

export default router;
