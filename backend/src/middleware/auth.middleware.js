const jwt = require('jsonwebtoken');

function autenticar(req, res, next) {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({
      ok: false,
      mensaje: 'Token de acceso requerido'
    });
  }

  const token = authorization.substring(7);

  try {
    const contenido = jwt.verify(token, process.env.JWT_SECRET, {
      issuer: 'seguimiento-inet-api',
      audience: 'seguimiento-inet-app'
    });

    req.usuario = {
      id: Number(contenido.sub),
      rol: contenido.rol
    };

    next();
  } catch {
    return res.status(401).json({
      ok: false,
      mensaje: 'Token inválido o vencido'
    });
  }
}

function autorizarRoles(...rolesPermitidos) {
  return (req, res, next) => {
    if (!req.usuario) {
      return res.status(401).json({
        ok: false,
        mensaje: 'Usuario no autenticado'
      });
    }

    if (!rolesPermitidos.includes(req.usuario.rol)) {
      return res.status(403).json({
        ok: false,
        mensaje: 'No tienes permisos para realizar esta operación'
      });
    }

    next();
  };
}

module.exports = {
  autenticar,
  autorizarRoles
};