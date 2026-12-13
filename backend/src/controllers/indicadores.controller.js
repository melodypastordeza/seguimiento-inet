const { pool } = require('../config/database');

function fechaValida(valor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor || '')) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().substring(0, 10) === valor;
}

async function obtenerResumen(req, res) {
  const fechaDesde = req.query.fechaDesde?.trim();
  const fechaHasta = req.query.fechaHasta?.trim();

  if (!fechaValida(fechaDesde) || !fechaValida(fechaHasta)) {
    return res.status(400).json({ ok: false, mensaje: 'Las fechas deben utilizar el formato AAAA-MM-DD' });
  }

  if (fechaHasta < fechaDesde) {
    return res.status(400).json({ ok: false, mensaje: 'La fecha final no puede ser anterior a la fecha inicial' });
  }

  try {
    const [[pedidos]] = await pool.execute(
      `SELECT
         COUNT(*) AS total,
         SUM(plan_estado_pedido = 'PLANIFICADO') AS planificados,
         SUM(plan_estado_pedido = 'ASIGNADO') AS asignados,
         SUM(plan_estado_pedido = 'EN_RUTA') AS en_ruta,
         SUM(plan_estado_pedido = 'ENTREGADO') AS entregados,
         SUM(plan_estado_pedido = 'RECHAZADO') AS rechazados,
         SUM(plan_estado_pedido = 'REPROGRAMADO') AS reprogramados,
         SUM(plan_estado_pedido = 'CANCELADO') AS cancelados
       FROM planificacion
       WHERE plan_fecha_despacho BETWEEN ? AND ?`,
      [fechaDesde, fechaHasta]
    );

    const [[rutas]] = await pool.execute(
      `SELECT
         COUNT(*) AS total,
         SUM(rut_estado = 'ASIGNADA') AS asignadas,
         SUM(rut_estado = 'EN_CURSO') AS en_curso,
         SUM(rut_estado = 'FINALIZADA') AS finalizadas,
         SUM(rut_estado = 'CANCELADA') AS canceladas
       FROM rutas
       WHERE rut_fecha_ruta BETWEEN ? AND ?`,
      [fechaDesde, fechaHasta]
    );

    const [avanceDiario] = await pool.execute(
      `SELECT
         DATE_FORMAT(plan_fecha_despacho, '%Y-%m-%d') AS fecha,
         COUNT(*) AS total,
         SUM(plan_estado_pedido = 'ENTREGADO') AS entregados,
         SUM(plan_estado_pedido IN ('RECHAZADO', 'REPROGRAMADO')) AS incidencias
       FROM planificacion
       WHERE plan_fecha_despacho BETWEEN ? AND ?
       GROUP BY plan_fecha_despacho
       ORDER BY plan_fecha_despacho`,
      [fechaDesde, fechaHasta]
    );

    const [ultimasRutas] = await pool.execute(
      `SELECT
         r.rut_id,
         r.rut_codigo,
         DATE_FORMAT(r.rut_fecha_ruta, '%Y-%m-%d') AS fecha,
         r.rut_estado,
         CONCAT(u.user_nombre, ' ', u.user_apellido) AS conductor,
         v.vhc_placa AS placa,
         COUNT(ar.asig_id) AS total_pedidos,
         SUM(ar.asig_estado = 'COMPLETADA') AS completados
       FROM rutas AS r
       INNER JOIN usuarios AS u ON u.user_id = r.rut_fkconductor_id
       INNER JOIN vehiculos AS v ON v.vhc_id = r.rut_fkvhc_id
       LEFT JOIN asignaciones_ruta AS ar ON ar.asig_fkrut_id = r.rut_id
       WHERE r.rut_fecha_ruta BETWEEN ? AND ?
       GROUP BY r.rut_id, r.rut_codigo, r.rut_fecha_ruta, r.rut_estado,
         u.user_nombre, u.user_apellido, v.vhc_placa
       ORDER BY r.rut_fecha_ruta DESC, r.rut_id DESC
       LIMIT 10`,
      [fechaDesde, fechaHasta]
    );

    const normalizar = (objeto) => Object.fromEntries(
      Object.entries(objeto).map(([clave, valor]) => [clave, Number(valor || 0)])
    );

    const resumenPedidos = normalizar(pedidos);
    const resumenRutas = normalizar(rutas);
    const cumplimiento = resumenPedidos.total > 0
      ? Number(((resumenPedidos.entregados / resumenPedidos.total) * 100).toFixed(1))
      : 0;
    const totalIncidencias = resumenPedidos.rechazados + resumenPedidos.reprogramados;
    const tasaIncidencias = resumenPedidos.total > 0
      ? Number(((totalIncidencias / resumenPedidos.total) * 100).toFixed(1))
      : 0;

    return res.status(200).json({
      ok: true,
      periodo: { fechaDesde, fechaHasta },
      pedidos: resumenPedidos,
      rutas: resumenRutas,
      indicadores: { cumplimiento, totalIncidencias, tasaIncidencias },
      avanceDiario: avanceDiario.map((fila) => ({
        fecha: fila.fecha,
        total: Number(fila.total || 0),
        entregados: Number(fila.entregados || 0),
        incidencias: Number(fila.incidencias || 0)
      })),
      ultimasRutas: ultimasRutas.map((fila) => ({
        ...fila,
        total_pedidos: Number(fila.total_pedidos || 0),
        completados: Number(fila.completados || 0)
      }))
    });
  } catch (error) {
    console.error('Error consultando indicadores:', error.message);
    return res.status(500).json({ ok: false, mensaje: 'No se pudieron consultar los indicadores' });
  }
}

module.exports = { obtenerResumen };
