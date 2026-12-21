import express from 'express';
import authMiddleware from '../../middlewares/authMiddleware.ts';
import * as usuarioController from './usuarioController.ts';

const router = express.Router();

router.post('/', usuarioController.criar);
router.get('/', authMiddleware, usuarioController.listar);
router.get('/:id', authMiddleware, usuarioController.buscarPorId);
router.put('/:id', authMiddleware, usuarioController.atualizar);
router.delete('/:id', authMiddleware, usuarioController.excluir);

export default router;
