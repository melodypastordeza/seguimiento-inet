function validarTelefonoUsuario(req, res, next) {
  const telefono = req.body?.telefono;

  if (telefono === undefined || telefono === null || String(telefono).trim() === '') {
    req.body.telefono = '';
    return next();
  }

  const telefonoNormalizado = String(telefono).trim();

  if (!/^\d{9}$/.test(telefonoNormalizado)) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El número de celular debe contener exactamente 9 dígitos'
    });
  }

  req.body.telefono = telefonoNormalizado;
  return next();
}

module.exports = {
  validarTelefonoUsuario
};
