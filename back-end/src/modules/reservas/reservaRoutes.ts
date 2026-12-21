import express from 'express';
import authMiddleware from '../../middlewares/authMiddleware.ts';
import * as reservaController from './reservaController.ts';

const router = express.Router();

router.use(authMiddleware);

router.post('/', reservaController.criar);
router.get('/', reservaController.listar);
router.put('/:id', reservaController.atualizar);
router.delete('/:id', reservaController.excluir);

export default router;
