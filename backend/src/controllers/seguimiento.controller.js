const { pool } = require('../config/database');

async function obtenerTrazabilidadPedido(req, res) {
  const planId = Number.parseInt(req.params.planId, 10);

  if (!Number.isInteger(planId) || planId <= 0) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El identificador del pedido no es válido'
    });
  }

  try {
    const [[pedido]] = await pool.execute(
      `SELECT plan_id
       FROM planificacion
       WHERE plan_id = ?
       LIMIT 1`,
      [planId]
    );

    if (!pedido) {
      return res.status(404).json({
        ok: false,
        mensaje: 'El pedido solicitado no existe'
      });
    }

    const [historial] = await pool.execute(
      `SELECT
         h.hist_id,
         h.hist_estado_anterior,
         h.hist_estado_nuevo,
         h.hist_comentario,
         h.hist_fecha_evento,
         CONCAT(u.user_nombre, ' ', u.user_apellido) AS usuario_nombre
       FROM historial_estados AS h
       LEFT JOIN usuarios AS u
         ON u.user_id = h.hist_fkusuario_id
       WHERE h.hist_fkplan_id = ?
       ORDER BY h.hist_fecha_evento DESC, h.hist_id DESC`,
      [planId]
    );

    const [evidencias] = await pool.execute(
      `SELECT
         evi_id,
         evi_tipo,
         evi_archivo_nombre,
         evi_mime_type,
         evi_descripcion,
         evi_capturado_en
       FROM evidencias
       WHERE evi_fkplan_id = ?
       ORDER BY evi_capturado_en DESC, evi_id DESC`,
      [planId]
    );

    return res.status(200).json({
      ok: true,
      historial,
      evidencias
    });
  } catch (error) {
    console.error('Error consultando la trazabilidad:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo consultar la trazabilidad del pedido'
    });
  }
}

module.exports = {
  obtenerTrazabilidadPedido
};
