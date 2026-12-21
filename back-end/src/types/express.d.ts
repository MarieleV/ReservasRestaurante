declare global {
  namespace Express {
    interface Request {
      /** Preenchido pelo authMiddleware. Existe somente nas rotas protegidas. */
      userId: number;
    }
  }
}

export {};
