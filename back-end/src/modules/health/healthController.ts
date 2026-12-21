import type { RequestHandler } from 'express';
import { verificarBanco } from './healthRepository.ts';

export const consultar: RequestHandler = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    await verificarBanco();
    res.json({ status: 'ok' });
  } catch (err) {
    req.log.error({ err }, 'Banco de dados indisponível');
    res.status(503).json({ status: 'indisponivel' });
  }
};
