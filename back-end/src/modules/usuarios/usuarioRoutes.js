const express = require('express');
const authMiddleware = require('../../middlewares/authMiddleware');
const usuarioController = require('./usuarioController');

const router = express.Router();

router.post('/', usuarioController.criar);
router.get('/', authMiddleware, usuarioController.listar);
router.get('/:id', authMiddleware, usuarioController.buscarPorId);
router.put('/:id', authMiddleware, usuarioController.atualizar);
router.delete('/:id', authMiddleware, usuarioController.excluir);

module.exports = router;
