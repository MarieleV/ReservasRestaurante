import express from 'express';
import authMiddleware from '../../middlewares/authMiddleware.ts';
import * as clienteController from './clienteController.ts';

const router = express.Router();

// Cadastro público
router.post('/', clienteController.criar);

router.get('/', authMiddleware, clienteController.listar);
router.delete('/:id', authMiddleware, clienteController.excluir);

export default router;
