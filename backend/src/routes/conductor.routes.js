const express = require('express');

const {
  autenticar,
  autorizarRoles
} = require('../middleware/auth.middleware');

const {
  obtenerMiRuta,
  obtenerMiPedido,
  iniciarMiRuta,
  actualizarEstadoMiPedido
} = require('../controllers/conductor.controller');

const router = express.Router();

router.use(autenticar);
router.use(autorizarRoles('CONDUCTOR'));

router.get('/mi-ruta', obtenerMiRuta);
router.get('/pedidos/:planId', obtenerMiPedido);
router.put('/rutas/:rutaId/iniciar', iniciarMiRuta);
router.put('/pedidos/:planId/estado', actualizarEstadoMiPedido);

module.exports = router;

