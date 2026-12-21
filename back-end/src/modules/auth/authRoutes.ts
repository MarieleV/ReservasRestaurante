import express from 'express';
import { autenticar } from '../../middlewares/authMiddleware.ts';
import { limitarLogin } from '../../middlewares/limiteLoginMiddleware.ts';
import * as authController from './authController.ts';

const router = express.Router();

router.post('/login', limitarLogin, authController.login);
router.get('/me', autenticar, authController.consultarConta);
// Sem `autenticar`: quem está com a sessão vencida também precisa conseguir sair.
router.post('/logout', authController.logout);

export default router;
