const { pool } = require('../config/database');

const ESTADOS_PEDIDO = [
  'PLANIFICADO',
  'ASIGNADO',
  'EN_RUTA',
  'ENTREGADO',
  'RECHAZADO',
  'REPROGRAMADO',
  'CANCELADO',
  'REEMPLAZADO'
];

function convertirEnteroPositivo(valor, predeterminado) {
  const numero = Number.parseInt(valor, 10);

  return Number.isInteger(numero) && numero > 0
    ? numero
    : predeterminado;
}

function fechaValida(valor) {
  if (!valor) {
    return true;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return false;
  }

  const fecha = new Date(`${valor}T00:00:00Z`);

  return !Number.isNaN(fecha.getTime()) &&
    fecha.toISOString().substring(0, 10) === valor;
}

async function listarPedidos(req, res) {
  const pagina = convertirEnteroPositivo(req.query.pagina, 1);
  const limite = Math.min(
    convertirEnteroPositivo(req.query.limite, 20),
    100
  );
  const desplazamiento = (pagina - 1) * limite;

  const fechaDesde = req.query.fechaDesde?.trim() || null;
  const fechaHasta = req.query.fechaHasta?.trim() || null;
  const estado = req.query.estado?.trim().toUpperCase() || null;
  const busqueda = req.query.busqueda?.trim() || null;
  const conductorId = req.query.conductorId
    ? Number.parseInt(req.query.conductorId, 10)
    : null;

  if (!fechaValida(fechaDesde) || !fechaValida(fechaHasta)) {
    return res.status(400).json({
      ok: false,
      mensaje: 'Las fechas deben utilizar el formato AAAA-MM-DD'
    });
  }

  if (fechaDesde && fechaHasta && fechaHasta < fechaDesde) {
    return res.status(400).json({
      ok: false,
      mensaje: 'La fecha final no puede ser anterior a la fecha inicial'
    });
  }

  if (estado && !ESTADOS_PEDIDO.includes(estado)) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El estado solicitado no es válido'
    });
  }

  if (
    req.query.conductorId &&
    (!Number.isInteger(conductorId) || conductorId <= 0)
  ) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El identificador del conductor no es válido'
    });
  }

  const condiciones = [];
  const parametros = [];

  if (fechaDesde) {
    condiciones.push('p.plan_fecha_despacho >= ?');
    parametros.push(fechaDesde);
  }

  if (fechaHasta) {
    condiciones.push('p.plan_fecha_despacho <= ?');
    parametros.push(fechaHasta);
  }

  if (estado) {
    condiciones.push('p.plan_estado_pedido = ?');
    parametros.push(estado);
  }

  if (conductorId) {
    condiciones.push('p.plan_fkconductor_id = ?');
    parametros.push(conductorId);
  }

  if (busqueda) {
    condiciones.push(`(
      p.plan_orden_venta LIKE ?
      OR p.plan_numero_guia LIKE ?
      OR p.plan_fkcliente_id LIKE ?
      OR p.plan_razon_social LIKE ?
    )`);

    const patron = `%${busqueda}%`;
    parametros.push(patron, patron, patron, patron);
  }

  const where = condiciones.length > 0
    ? `WHERE ${condiciones.join(' AND ')}`
    : '';

  try {
    const [[conteo]] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM planificacion AS p
       ${where}`,
      parametros
    );

    const [pedidos] = await pool.execute(
      `SELECT
         p.plan_id,
         p.plan_fecha_despacho,
         p.plan_orden_venta,
         p.plan_numero_guia,
         p.plan_fkcliente_id AS cliente_codigo,
         p.plan_razon_social,
         p.plan_direccion_entrega,
         p.plan_referencia_entrega,
         p.plan_monto_despacho,
         p.plan_secuencia_planificada,
         p.plan_estado_pedido,
         p.plan_estado_validacion,
         p.plan_observaciones,
         v.vhc_id AS vehiculo_id,
         v.vhc_placa,
         CONCAT(c.user_nombre, ' ', c.user_apellido)
           AS conductor_nombre,
         c.user_id AS conductor_id,
         p.plan_actualizado_en
       FROM planificacion AS p
       LEFT JOIN vehiculos AS v
         ON v.vhc_id = p.plan_fkvhc_id
       LEFT JOIN usuarios AS c
         ON c.user_id = p.plan_fkconductor_id
       ${where}
       ORDER BY
         p.plan_fecha_despacho DESC,
         p.plan_id DESC
       LIMIT ? OFFSET ?`,
      [...parametros, limite, desplazamiento]
    );

    const total = Number(conteo.total);

    return res.status(200).json({
      ok: true,
      paginacion: {
        pagina,
        limite,
        total,
        totalPaginas: Math.ceil(total / limite)
      },
      filtros: {
        fechaDesde,
        fechaHasta,
        estado,
        busqueda,
        conductorId
      },
      pedidos
    });
  } catch (error) {
    console.error('Error consultando la planificación:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo consultar la planificación'
    });
  }
}

async function obtenerPedido(req, res) {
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
         p.*,
         cli.cli_ruc,
         cli.cli_razon_social AS cliente_razon_social_actual,
         v.vhc_placa,
         v.vhc_marca,
         v.vhc_modelo,
         c.user_id AS conductor_id,
         c.user_nombre AS conductor_nombre,
         c.user_apellido AS conductor_apellido,
         c.user_telefono AS conductor_telefono,
         cc.cp_codigo AS carga_creacion_codigo,
         cu.cp_codigo AS ultima_carga_codigo
       FROM planificacion AS p
       INNER JOIN clientes AS cli
         ON cli.cli_codigo = p.plan_fkcliente_id
       LEFT JOIN vehiculos AS v
         ON v.vhc_id = p.plan_fkvhc_id
       LEFT JOIN usuarios AS c
         ON c.user_id = p.plan_fkconductor_id
       INNER JOIN cargas_planificacion AS cc
         ON cc.cp_id = p.plan_fkcarga_creacion_id
       INNER JOIN cargas_planificacion AS cu
         ON cu.cp_id = p.plan_fkultima_carga_id
       WHERE p.plan_id = ?
       LIMIT 1`,
      [planId]
    );

    if (pedidos.length === 0) {
      return res.status(404).json({
        ok: false,
        mensaje: 'El pedido solicitado no existe'
      });
    }

    const [asignaciones] = await pool.execute(
      `SELECT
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
       WHERE ar.asig_fkplan_id = ?
       ORDER BY
         (ar.asig_estado = 'ACTIVA') DESC,
         ar.asig_id DESC
       LIMIT 1`,
      [planId]
    );

    return res.status(200).json({
      ok: true,
      pedido: pedidos[0],
      asignacionActual: asignaciones[0] || null
    });
  } catch (error) {
    console.error('Error consultando el pedido:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo consultar el detalle del pedido'
    });
  }
}

module.exports = {
  listarPedidos,
  obtenerPedido
};

