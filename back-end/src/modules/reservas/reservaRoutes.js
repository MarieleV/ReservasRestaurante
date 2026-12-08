const express = require('express');
const authMiddleware = require('../../middlewares/authMiddleware');
const reservaController = require('./reservaController');

const router = express.Router();

router.use(authMiddleware);

router.post('/', reservaController.criar);
router.get('/', reservaController.listar);
router.put('/:id', reservaController.atualizar);
router.delete('/:id', reservaController.excluir);

module.exports = router;
