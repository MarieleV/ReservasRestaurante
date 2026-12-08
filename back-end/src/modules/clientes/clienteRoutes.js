const express = require('express');
const authMiddleware = require('../../middlewares/authMiddleware');
const clienteController = require('./clienteController');

const router = express.Router();

// Cadastro público
router.post('/', clienteController.criar);

router.get('/', authMiddleware, clienteController.listar);
router.delete('/:id', authMiddleware, clienteController.excluir);

module.exports = router;
