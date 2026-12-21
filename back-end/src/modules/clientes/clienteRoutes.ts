import express from 'express';
import { autenticar, exigirPapel } from '../../middlewares/authMiddleware.ts';
import * as clienteController from './clienteController.ts';

const router = express.Router();

// Cadastro público
router.post('/', clienteController.criar);

router.use(autenticar);

router.get('/', exigirPapel('admin'), clienteController.listar);
router.delete('/:id', clienteController.excluir);

export default router;
