const express = require('express');
const rateLimit = require('express-rate-limit');

const {
  iniciarSesion,
  obtenerPerfil,
  cambiarPassword
} = require('../controllers/auth.controller');

const { autenticar } = require('../middleware/auth.middleware');

const router = express.Router();

const limiteInicioSesion = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    mensaje: 'Demasiados intentos. Inténtalo nuevamente en 15 minutos'
  }
});

router.post('/login', limiteInicioSesion, iniciarSesion);
router.get('/perfil', autenticar, obtenerPerfil);
router.put('/password', autenticar, cambiarPassword);

module.exports = router;