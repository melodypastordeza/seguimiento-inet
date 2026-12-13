const express = require('express');
const { listarUsuarios, crearUsuario } = require('../controllers/usuarios.controller');
const { actualizarEstadoUsuario } = require('../controllers/usuarios-estado.controller');
const { autenticar, autorizarRoles } = require('../middleware/auth.middleware');
const { validarTelefonoUsuario } = require('../middleware/validar-telefono.middleware');

const router = express.Router();
router.use(autenticar);
router.use(autorizarRoles('ADMIN_TI'));
router.get('/', listarUsuarios);
router.post('/', validarTelefonoUsuario, crearUsuario);
router.patch('/:usuarioId/estado', actualizarEstadoUsuario);

module.exports = router;
