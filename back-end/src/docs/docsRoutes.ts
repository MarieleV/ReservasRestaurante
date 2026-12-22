import express from 'express';
import swaggerUi from 'swagger-ui-express';
import documento from './openapi.ts';

const router = express.Router();

/** A especificação, para ferramentas como Postman e geradores de cliente. */
router.get('/openapi.json', (_req, res) => {
  res.json(documento);
});

// Os arquivos da página vêm do próprio servidor: a política de segurança do Helmet bloqueia scripts de outros sites.
router.use('/', swaggerUi.serve, swaggerUi.setup(documento, { customSiteTitle: 'Restaurante Nobre: API' }));

export default router;
