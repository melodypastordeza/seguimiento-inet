const express = require('express');

const {
  autenticar,
  autorizarRoles
} = require('../middleware/auth.middleware');

const {
  obtenerCatalogoAsignacionRuta
} = require('../controllers/catalogos.controller');

const router = express.Router();

router.use(autenticar);
router.use(autorizarRoles('PLANIFICADOR', 'ADMIN_TI'));

router.get('/asignacion-ruta', obtenerCatalogoAsignacionRuta);

module.exports = router;
