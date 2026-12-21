import express from 'express';
import { autenticar, exigirPapel } from '../../middlewares/authMiddleware.ts';
import * as usuarioController from './usuarioController.ts';

const router = express.Router();

// Cadastro público
router.post('/', usuarioController.criar);

router.use(autenticar);

router.get('/', exigirPapel('admin'), usuarioController.listar);
router.get('/:id', usuarioController.buscarPorId);
router.put('/:id', usuarioController.atualizar);
router.delete('/:id', usuarioController.excluir);

export default router;
