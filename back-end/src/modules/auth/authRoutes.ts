import express from 'express';
const router = express.Router();
import * as authController from './authController.ts';

router.post('/login', authController.login);

export default router;
