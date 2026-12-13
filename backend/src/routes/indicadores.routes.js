const express = require('express');
const { autenticar, autorizarRoles } = require('../middleware/auth.middleware');
const { obtenerResumen } = require('../controllers/indicadores.controller');
const router = express.Router();
router.use(autenticar);
router.use(autorizarRoles('JEFATURA', 'ADMIN_TI', 'PLANIFICADOR'));
router.get('/resumen', obtenerResumen);
module.exports = router;
