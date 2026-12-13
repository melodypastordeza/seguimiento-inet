const express = require('express');
const { autenticar, autorizarRoles } = require('../middleware/auth.middleware');
const { listarAuditoria } = require('../controllers/auditoria.controller');
const router = express.Router();
router.use(autenticar);
router.use(autorizarRoles('ADMIN_TI'));
router.get('/', listarAuditoria);
module.exports = router;
