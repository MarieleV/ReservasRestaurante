import express from 'express';
import * as healthController from './healthController.ts';

const router = express.Router();

router.get('/', healthController.consultar);

export default router;
