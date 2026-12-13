const express = require('express');
const { autenticar, autorizarRoles } = require('../middleware/auth.middleware');
const { uploadExcel } = require('../middleware/upload.middleware');
const { validarArchivo, importarArchivo, listarCargas, listarErroresCarga } = require('../controllers/planificacion.controller');
const { listarPedidos, obtenerPedido } = require('../controllers/pedidos.controller');
const { obtenerTrazabilidadPedido } = require('../controllers/seguimiento.controller');
const router = express.Router();

router.get('/pedidos',autenticar,autorizarRoles('PLANIFICADOR','ADMIN_TI','ASESOR','JEFATURA'),listarPedidos);
router.get('/pedidos/:planId/trazabilidad',autenticar,autorizarRoles('PLANIFICADOR','ADMIN_TI','ASESOR','JEFATURA'),obtenerTrazabilidadPedido);
router.get('/pedidos/:planId',autenticar,autorizarRoles('PLANIFICADOR','ADMIN_TI','ASESOR','JEFATURA'),obtenerPedido);
router.get('/cargas',autenticar,autorizarRoles('PLANIFICADOR','ADMIN_TI'),listarCargas);
router.get('/cargas/:cargaId/errores',autenticar,autorizarRoles('PLANIFICADOR','ADMIN_TI'),listarErroresCarga);
router.post('/validar',autenticar,autorizarRoles('PLANIFICADOR','ADMIN_TI'),uploadExcel.single('archivo'),validarArchivo);
router.post('/importar',autenticar,autorizarRoles('PLANIFICADOR','ADMIN_TI'),uploadExcel.single('archivo'),importarArchivo);

module.exports = router;
