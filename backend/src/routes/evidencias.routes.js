const express = require('express');

const {
  autenticar,
  autorizarRoles
} = require('../middleware/auth.middleware');

const {
  uploadEvidencia
} = require('../middleware/evidencia-upload.middleware');

const {
  subirEvidencia,
  descargarEvidencia
} = require('../controllers/evidencias.controller');

const router = express.Router();

router.post(
  '/pedidos/:planId',
  autenticar,
  autorizarRoles('CONDUCTOR'),
  uploadEvidencia.single('archivo'),
  subirEvidencia
);

router.get(
  '/:evidenciaId/archivo',
  autenticar,
  autorizarRoles(
    'CONDUCTOR',
    'PLANIFICADOR',
    'ADMIN_TI',
    'ASESOR',
    'JEFATURA'
  ),
  descargarEvidencia
);

module.exports = router;

