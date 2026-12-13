const { pool } = require('../config/database');

function fechaValida(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return false;
  }

  const fecha = new Date(`${valor}T00:00:00Z`);

  return !Number.isNaN(fecha.getTime()) &&
    fecha.toISOString().substring(0, 10) === valor;
}

function fechaActual() {
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');

  return `${anio}-${mes}-${dia}`;
}

async function obtenerMiRuta(req, res) {
  const fecha = req.query.fecha?.trim() || fechaActual();

  if (!fechaValida(fecha)) {
    return res.status(400).json({
      ok: false,
      mensaje: 'La fecha debe utilizar el formato AAAA-MM-DD'
    });
  }

  try {
    const [rutas] = await pool.execute(
      `SELECT
         r.rut_id,
         r.rut_codigo,
         DATE_FORMAT(r.rut_fecha_ruta, '%Y-%m-%d')
           AS rut_fecha_ruta,
         r.rut_estado,
         r.rut_hora_inicio,
         r.rut_hora_fin,
         r.rut_observaciones,
         v.vhc_id AS vehiculo_id,
         v.vhc_placa,
         v.vhc_marca,
         v.vhc_modelo
       FROM rutas AS r
       INNER JOIN vehiculos AS v
         ON v.vhc_id = r.rut_fkvhc_id
       WHERE r.rut_fkconductor_id = ?
         AND r.rut_fecha_ruta = ?
         AND r.rut_estado <> 'CANCELADA'
       ORDER BY r.rut_id DESC
       LIMIT 1`,
      [req.usuario.id, fecha]
    );

    if (rutas.length === 0) {
      return res.status(200).json({
        ok: true,
        mensaje: 'No tienes una ruta asignada para la fecha seleccionada',
        fecha,
        ruta: null,
        pedidos: []
      });
    }

    const ruta = rutas[0];

    const [pedidos] = await pool.execute(
      `SELECT
         ar.asig_id,
         ar.asig_secuencia,
         ar.asig_estado,
         ar.asig_hora_estimada,
         p.plan_id,
         p.plan_orden_venta,
         p.plan_numero_guia,
         p.plan_fkcliente_id,
         p.plan_razon_social,
         p.plan_direccion_entrega,
         p.plan_referencia_entrega,
         p.plan_monto_despacho,
         p.plan_estado_pedido,
         p.plan_observaciones
       FROM asignaciones_ruta AS ar
       INNER JOIN planificacion AS p
         ON p.plan_id = ar.asig_fkplan_id
       WHERE ar.asig_fkrut_id = ?
         AND ar.asig_estado <> 'RETIRADA'
       ORDER BY ar.asig_secuencia`,
      [ruta.rut_id]
    );

    return res.status(200).json({
      ok: true,
      fecha,
      ruta,
      resumen: {
        total: pedidos.length,
        completados: pedidos.filter(
          (pedido) => pedido.asig_estado === 'COMPLETADA'
        ).length,
        pendientes: pedidos.filter(
          (pedido) => pedido.asig_estado === 'ACTIVA'
        ).length
      },
      pedidos
    });
  } catch (error) {
    console.error('Error consultando la ruta del conductor:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo consultar la ruta asignada'
    });
  }
}

async function obtenerMiPedido(req, res) {
  const planId = Number.parseInt(req.params.planId, 10);

  if (!Number.isInteger(planId) || planId <= 0) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El identificador del pedido no es válido'
    });
  }

  try {
    const [pedidos] = await pool.execute(
      `SELECT
         p.plan_id,
         p.plan_fecha_despacho,
         p.plan_orden_venta,
         p.plan_numero_guia,
         p.plan_fkcliente_id,
         p.plan_razon_social,
         p.plan_direccion_entrega,
         p.plan_referencia_entrega,
         p.plan_monto_despacho,
         p.plan_estado_pedido,
         p.plan_observaciones,
         ar.asig_id,
         ar.asig_secuencia,
         ar.asig_estado,
         ar.asig_hora_estimada,
         r.rut_id,
         r.rut_codigo,
         r.rut_fecha_ruta,
         r.rut_estado
       FROM asignaciones_ruta AS ar
       INNER JOIN rutas AS r
         ON r.rut_id = ar.asig_fkrut_id
       INNER JOIN planificacion AS p
         ON p.plan_id = ar.asig_fkplan_id
       WHERE p.plan_id = ?
         AND r.rut_fkconductor_id = ?
         AND ar.asig_estado <> 'RETIRADA'
         AND r.rut_estado <> 'CANCELADA'
       ORDER BY ar.asig_id DESC
       LIMIT 1`,
      [planId, req.usuario.id]
    );

    if (pedidos.length === 0) {
      return res.status(404).json({
        ok: false,
        mensaje: 'El pedido no existe o no está asignado al conductor'
      });
    }

    const [historial] = await pool.execute(
      `SELECT
         hist_id,
         hist_estado_anterior,
         hist_estado_nuevo,
         hist_comentario,
         hist_fecha_evento
       FROM historial_estados
       WHERE hist_fkplan_id = ?
       ORDER BY hist_fecha_evento DESC, hist_id DESC`,
      [planId]
    );

    const [evidencias] = await pool.execute(
      `SELECT
         evi_id,
         evi_tipo,
         evi_archivo_nombre,
         evi_archivo_url,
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
      pedido: pedidos[0],
      historial,
      evidencias
    });
  } catch (error) {
    console.error('Error consultando el pedido del conductor:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo consultar el detalle del pedido'
    });
  }
}

async function iniciarMiRuta(req, res) {
  const rutaId = Number.parseInt(req.params.rutaId, 10);

  if (!Number.isInteger(rutaId) || rutaId <= 0) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El identificador de la ruta no es válido'
    });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [rutas] = await connection.execute(
      `SELECT rut_id, rut_codigo, rut_estado
       FROM rutas
       WHERE rut_id = ?
         AND rut_fkconductor_id = ?
       LIMIT 1
       FOR UPDATE`,
      [rutaId, req.usuario.id]
    );

    if (rutas.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        ok: false,
        mensaje: 'La ruta no existe o no pertenece al conductor'
      });
    }

    const ruta = rutas[0];

    if (ruta.rut_estado === 'EN_CURSO') {
      await connection.rollback();

      return res.status(200).json({
        ok: true,
        mensaje: 'La ruta ya se encuentra en curso',
        ruta: {
          id: ruta.rut_id,
          codigo: ruta.rut_codigo,
          estado: ruta.rut_estado
        }
      });
    }

    if (ruta.rut_estado !== 'ASIGNADA') {
      await connection.rollback();

      return res.status(409).json({
        ok: false,
        mensaje: `No se puede iniciar una ruta en estado ${ruta.rut_estado}`
      });
    }

    const [pedidos] = await connection.execute(
      `SELECT p.plan_id, p.plan_estado_pedido
       FROM asignaciones_ruta AS ar
       INNER JOIN planificacion AS p
         ON p.plan_id = ar.asig_fkplan_id
       WHERE ar.asig_fkrut_id = ?
         AND ar.asig_estado = 'ACTIVA'
       FOR UPDATE`,
      [rutaId]
    );

    if (pedidos.length === 0) {
      await connection.rollback();

      return res.status(409).json({
        ok: false,
        mensaje: 'La ruta no tiene pedidos activos'
      });
    }

    await connection.execute(
      `UPDATE rutas
       SET
         rut_estado = 'EN_CURSO',
         rut_hora_inicio = COALESCE(
           rut_hora_inicio,
           CURRENT_TIMESTAMP(3)
         )
       WHERE rut_id = ?`,
      [rutaId]
    );

    for (const pedido of pedidos) {
      if (pedido.plan_estado_pedido !== 'ASIGNADO') {
        continue;
      }

      await connection.execute(
        `UPDATE planificacion
         SET plan_estado_pedido = 'EN_RUTA'
         WHERE plan_id = ?`,
        [pedido.plan_id]
      );

      await connection.execute(
        `INSERT INTO historial_estados (
           hist_fkplan_id,
           hist_fkusuario_id,
           hist_estado_anterior,
           hist_estado_nuevo,
           hist_comentario
         )
         VALUES (?, ?, 'ASIGNADO', 'EN_RUTA', ?)`,
        [
          pedido.plan_id,
          req.usuario.id,
          `Inicio de la ruta ${ruta.rut_codigo}`
        ]
      );
    }

    await connection.execute(
      `INSERT INTO auditoria (
         aud_fkuser_id,
         aud_entidad,
         aud_entidad_id,
         aud_accion,
         aud_datos_anteriores,
         aud_datos_nuevos,
         aud_direccion_ip,
         aud_user_agent
       )
       VALUES (?, 'rutas', ?, 'ACTUALIZAR', ?, ?, ?, ?)`,
      [
        req.usuario.id,
        String(rutaId),
        JSON.stringify({ estado: 'ASIGNADA' }),
        JSON.stringify({ estado: 'EN_CURSO' }),
        req.ip || null,
        req.get('user-agent')?.slice(0, 500) || null
      ]
    );

    await connection.commit();

    return res.status(200).json({
      ok: true,
      mensaje: 'Ruta iniciada correctamente',
      ruta: {
        id: ruta.rut_id,
        codigo: ruta.rut_codigo,
        estado: 'EN_CURSO'
      }
    });
  } catch (error) {
    await connection.rollback();

    console.error('Error iniciando la ruta:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo iniciar la ruta'
    });
  } finally {
    connection.release();
  }
}

async function actualizarEstadoMiPedido(req, res) {
  const planId = Number.parseInt(req.params.planId, 10);
  const estadoNuevo = req.body?.estado?.trim().toUpperCase();
  const comentario = req.body?.comentario?.trim() || null;
  const estadosPermitidos = [
    'ENTREGADO',
    'RECHAZADO',
    'REPROGRAMADO'
  ];

  if (!Number.isInteger(planId) || planId <= 0) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El identificador del pedido no es válido'
    });
  }

  if (!estadosPermitidos.includes(estadoNuevo)) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El estado debe ser ENTREGADO, RECHAZADO o REPROGRAMADO'
    });
  }

  if (
    ['RECHAZADO', 'REPROGRAMADO'].includes(estadoNuevo) &&
    !comentario
  ) {
    return res.status(400).json({
      ok: false,
      mensaje: 'Debes indicar el motivo del rechazo o reprogramación'
    });
  }

  if (comentario && comentario.length > 500) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El comentario no puede superar los 500 caracteres'
    });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [pedidos] = await connection.execute(
      `SELECT
         p.plan_id,
         p.plan_estado_pedido,
         ar.asig_id,
         ar.asig_estado,
         r.rut_id,
         r.rut_codigo,
         r.rut_estado
       FROM asignaciones_ruta AS ar
       INNER JOIN rutas AS r
         ON r.rut_id = ar.asig_fkrut_id
       INNER JOIN planificacion AS p
         ON p.plan_id = ar.asig_fkplan_id
       WHERE p.plan_id = ?
         AND r.rut_fkconductor_id = ?
         AND ar.asig_estado <> 'RETIRADA'
         AND r.rut_estado <> 'CANCELADA'
       ORDER BY ar.asig_id DESC
       LIMIT 1
       FOR UPDATE`,
      [planId, req.usuario.id]
    );

    if (pedidos.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        ok: false,
        mensaje: 'El pedido no está asignado al conductor'
      });
    }

    const pedido = pedidos[0];

    if (pedido.plan_estado_pedido === estadoNuevo) {
      await connection.rollback();

      return res.status(200).json({
        ok: true,
        mensaje: `El pedido ya se encuentra en estado ${estadoNuevo}`
      });
    }

    if (pedido.rut_estado !== 'EN_CURSO') {
      await connection.rollback();

      return res.status(409).json({
        ok: false,
        mensaje: 'La ruta debe estar en curso para actualizar el pedido'
      });
    }

    if (
      pedido.plan_estado_pedido !== 'EN_RUTA' ||
      pedido.asig_estado !== 'ACTIVA'
    ) {
      await connection.rollback();

      return res.status(409).json({
        ok: false,
        mensaje: 'El pedido no se encuentra pendiente de atención'
      });
    }

    await connection.execute(
      `UPDATE planificacion
       SET
         plan_estado_pedido = ?,
         plan_fecha_cierre = CASE
           WHEN ? IN ('ENTREGADO', 'RECHAZADO')
             THEN CURRENT_TIMESTAMP(3)
           ELSE NULL
         END
       WHERE plan_id = ?`,
      [estadoNuevo, estadoNuevo, planId]
    );

    await connection.execute(
      `UPDATE asignaciones_ruta
       SET asig_estado = 'COMPLETADA'
       WHERE asig_id = ?`,
      [pedido.asig_id]
    );

    await connection.execute(
      `INSERT INTO historial_estados (
         hist_fkplan_id,
         hist_fkusuario_id,
         hist_estado_anterior,
         hist_estado_nuevo,
         hist_comentario
       )
       VALUES (?, ?, 'EN_RUTA', ?, ?)`,
      [planId, req.usuario.id, estadoNuevo, comentario]
    );

    const [[pendientes]] = await connection.execute(
      `SELECT COUNT(*) AS total
       FROM asignaciones_ruta
       WHERE asig_fkrut_id = ?
         AND asig_estado = 'ACTIVA'`,
      [pedido.rut_id]
    );

    let rutaFinalizada = false;

    if (Number(pendientes.total) === 0) {
      await connection.execute(
        `UPDATE rutas
         SET
           rut_estado = 'FINALIZADA',
           rut_hora_fin = CURRENT_TIMESTAMP(3)
         WHERE rut_id = ?`,
        [pedido.rut_id]
      );

      rutaFinalizada = true;
    }

    await connection.execute(
      `INSERT INTO auditoria (
         aud_fkuser_id,
         aud_entidad,
         aud_entidad_id,
         aud_accion,
         aud_datos_anteriores,
         aud_datos_nuevos,
         aud_direccion_ip,
         aud_user_agent
       )
       VALUES (?, 'planificacion', ?, 'ACTUALIZAR', ?, ?, ?, ?)`,
      [
        req.usuario.id,
        String(planId),
        JSON.stringify({ estado: 'EN_RUTA' }),
        JSON.stringify({ estado: estadoNuevo, comentario }),
        req.ip || null,
        req.get('user-agent')?.slice(0, 500) || null
      ]
    );

    await connection.commit();

    return res.status(200).json({
      ok: true,
      mensaje: `Pedido actualizado a ${estadoNuevo}`,
      pedido: {
        id: planId,
        estado: estadoNuevo
      },
      ruta: {
        id: pedido.rut_id,
        finalizada: rutaFinalizada
      }
    });
  } catch (error) {
    await connection.rollback();

    console.error('Error actualizando el pedido:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo actualizar el estado del pedido'
    });
  } finally {
    connection.release();
  }
}

module.exports = {
  obtenerMiRuta,
  obtenerMiPedido,
  iniciarMiRuta,
  actualizarEstadoMiPedido
};

