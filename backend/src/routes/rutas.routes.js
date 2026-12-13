const express = require('express');

const {
  autenticar,
  autorizarRoles
} = require('../middleware/auth.middleware');

const {
  crearRuta,
  listarRutas,
  obtenerRuta
} = require('../controllers/rutas.controller');

const router = express.Router();

router.use(autenticar);
router.use(autorizarRoles('PLANIFICADOR', 'ADMIN_TI'));

router.get('/', listarRutas);
router.get('/:rutaId', obtenerRuta);
router.post('/', crearRuta);

module.exports = router;

