const crypto = require('crypto');

const { pool } = require('../config/database');

const ESTADOS_RUTA = [
  'BORRADOR',
  'ASIGNADA',
  'EN_CURSO',
  'FINALIZADA',
  'CANCELADA'
];

function enteroPositivo(valor) {
  const numero = Number.parseInt(valor, 10);

  return Number.isInteger(numero) && numero > 0
    ? numero
    : null;
}

function fechaValida(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return false;
  }

  const fecha = new Date(`${valor}T00:00:00Z`);

  return !Number.isNaN(fecha.getTime()) &&
    fecha.toISOString().substring(0, 10) === valor;
}

function horaValida(valor) {
  return valor === null ||
    valor === undefined ||
    valor === '' ||
    /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(valor);
}

function generarCodigoRuta(fechaRuta) {
  const fecha = fechaRuta.replace(/-/g, '');
  const sufijo = crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase();

  return `RUT-${fecha}-${sufijo}`;
}

function validarPedidos(pedidos) {
  if (!Array.isArray(pedidos) || pedidos.length === 0) {
    return 'Debes seleccionar al menos un pedido';
  }

  const ids = new Set();
  const secuencias = new Set();

  for (const pedido of pedidos) {
    const planId = enteroPositivo(pedido.planId);
    const secuencia = enteroPositivo(pedido.secuencia);

    if (!planId) {
      return 'Todos los pedidos deben tener un identificador válido';
    }

    if (!secuencia) {
      return 'Todas las secuencias deben ser números mayores que cero';
    }

    if (ids.has(planId)) {
      return `El pedido ${planId} está repetido`;
    }

    if (secuencias.has(secuencia)) {
      return `La secuencia ${secuencia} está repetida`;
    }

    if (!horaValida(pedido.horaEstimada)) {
      return `La hora estimada del pedido ${planId} no es válida`;
    }

    ids.add(planId);
    secuencias.add(secuencia);
  }

  return null;
}

async function crearRuta(req, res) {
  const {
    fechaRuta,
    conductorId: conductorRecibido,
    vehiculoId: vehiculoRecibido,
    observaciones,
    pedidos
  } = req.body || {};

  const conductorId = enteroPositivo(conductorRecibido);
  const vehiculoId = enteroPositivo(vehiculoRecibido);

  if (!fechaValida(fechaRuta)) {
    return res.status(400).json({
      ok: false,
      mensaje: 'La fecha de la ruta debe utilizar el formato AAAA-MM-DD'
    });
  }

  if (!conductorId || !vehiculoId) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El conductor y el vehículo son obligatorios'
    });
  }

  if (
    observaciones &&
    (typeof observaciones !== 'string' || observaciones.length > 500)
  ) {
    return res.status(400).json({
      ok: false,
      mensaje: 'Las observaciones no pueden superar los 500 caracteres'
    });
  }

  const errorPedidos = validarPedidos(pedidos);

  if (errorPedidos) {
    return res.status(400).json({
      ok: false,
      mensaje: errorPedidos
    });
  }

  const pedidosNormalizados = pedidos.map((pedido) => ({
    planId: enteroPositivo(pedido.planId),
    secuencia: enteroPositivo(pedido.secuencia),
    horaEstimada: pedido.horaEstimada || null
  }));

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [conductores] = await connection.execute(
      `SELECT u.user_id
       FROM usuarios AS u
       INNER JOIN roles AS r
         ON r.rol_id = u.user_fkrol_id
       WHERE u.user_id = ?
         AND u.user_activo = TRUE
         AND r.rol_activo = TRUE
         AND r.rol_codigo = 'CONDUCTOR'
       LIMIT 1
       FOR UPDATE`,
      [conductorId]
    );

    if (conductores.length === 0) {
      await connection.rollback();

      return res.status(400).json({
        ok: false,
        mensaje: 'El conductor no existe, está inactivo o no tiene el rol correcto'
      });
    }

    const [vehiculos] = await connection.execute(
      `SELECT vhc_id
       FROM vehiculos
       WHERE vhc_id = ?
         AND vhc_activo = TRUE
       LIMIT 1
       FOR UPDATE`,
      [vehiculoId]
    );

    if (vehiculos.length === 0) {
      await connection.rollback();

      return res.status(400).json({
        ok: false,
        mensaje: 'El vehículo no existe o está inactivo'
      });
    }

    const [rutasExistentes] = await connection.execute(
      `SELECT rut_id, rut_codigo
       FROM rutas
       WHERE rut_fecha_ruta = ?
         AND rut_estado NOT IN ('FINALIZADA', 'CANCELADA')
         AND (
           rut_fkconductor_id = ?
           OR rut_fkvhc_id = ?
         )
       LIMIT 1
       FOR UPDATE`,
      [fechaRuta, conductorId, vehiculoId]
    );

    if (rutasExistentes.length > 0) {
      await connection.rollback();

      return res.status(409).json({
        ok: false,
        mensaje: 'El conductor o el vehículo ya tiene una ruta activa en esa fecha',
        rutaExistente: rutasExistentes[0]
      });
    }

    const planIds = pedidosNormalizados.map((pedido) => pedido.planId);
    const marcadores = planIds.map(() => '?').join(', ');

    const [planes] = await connection.execute(
      `SELECT
         plan_id,
         plan_estado_pedido,
         plan_fkvhc_id,
         DATE_FORMAT(plan_fecha_despacho, '%Y-%m-%d')
           AS fecha_despacho
       FROM planificacion
       WHERE plan_id IN (${marcadores})
       FOR UPDATE`,
      planIds
    );

    if (planes.length !== planIds.length) {
      await connection.rollback();

      const encontrados = new Set(planes.map((plan) => plan.plan_id));
      const faltantes = planIds.filter((id) => !encontrados.has(id));

      return res.status(400).json({
        ok: false,
        mensaje: 'Uno o más pedidos no existen',
        pedidosNoEncontrados: faltantes
      });
    }

    const noAsignables = planes.filter(
      (plan) => !['PLANIFICADO', 'ASIGNADO'].includes(
        plan.plan_estado_pedido
      )
    );

    if (noAsignables.length > 0) {
      await connection.rollback();

      return res.status(409).json({
        ok: false,
        mensaje: 'Uno o más pedidos no se encuentran disponibles para asignación',
        pedidosNoAsignables: noAsignables
      });
    }

    const fechaDistinta = planes.filter(
      (plan) => plan.fecha_despacho !== fechaRuta
    );

    if (fechaDistinta.length > 0) {
      await connection.rollback();

      return res.status(409).json({
        ok: false,
        mensaje: 'Todos los pedidos deben corresponder a la fecha de la ruta',
        pedidosConFechaDistinta: fechaDistinta
      });
    }

    const vehiculoDistinto = planes.filter(
      (plan) => plan.plan_fkvhc_id &&
        Number(plan.plan_fkvhc_id) !== vehiculoId
    );

    if (vehiculoDistinto.length > 0) {
      await connection.rollback();

      return res.status(409).json({
        ok: false,
        mensaje: 'Uno o más pedidos están planificados para otro vehículo',
        pedidosConVehiculoDistinto: vehiculoDistinto
      });
    }

    const [asignacionesActivas] = await connection.execute(
      `SELECT
         ar.asig_fkplan_id AS plan_id,
         r.rut_codigo
       FROM asignaciones_ruta AS ar
       INNER JOIN rutas AS r
         ON r.rut_id = ar.asig_fkrut_id
       WHERE ar.asig_fkplan_id IN (${marcadores})
         AND ar.asig_estado = 'ACTIVA'
       FOR UPDATE`,
      planIds
    );

    if (asignacionesActivas.length > 0) {
      await connection.rollback();

      return res.status(409).json({
        ok: false,
        mensaje: 'Uno o más pedidos ya pertenecen a otra ruta activa',
        asignacionesActivas
      });
    }

    const codigoRuta = generarCodigoRuta(fechaRuta);

    const [resultadoRuta] = await connection.execute(
      `INSERT INTO rutas (
         rut_codigo,
         rut_fecha_ruta,
         rut_fkconductor_id,
         rut_fkvhc_id,
         rut_estado,
         rut_observaciones,
         rut_fkcreado_por
       )
       VALUES (?, ?, ?, ?, 'ASIGNADA', ?, ?)`,
      [
        codigoRuta,
        fechaRuta,
        conductorId,
        vehiculoId,
        observaciones?.trim() || null,
        req.usuario.id
      ]
    );

    const rutaId = resultadoRuta.insertId;

    for (const pedido of pedidosNormalizados) {
      await connection.execute(
        `INSERT INTO asignaciones_ruta (
           asig_fkrut_id,
           asig_fkplan_id,
           asig_secuencia,
           asig_hora_estimada,
           asig_estado
         )
         VALUES (?, ?, ?, ?, 'ACTIVA')`,
        [
          rutaId,
          pedido.planId,
          pedido.secuencia,
          pedido.horaEstimada
        ]
      );

      await connection.execute(
        `UPDATE planificacion
         SET
           plan_fkconductor_id = ?,
           plan_fkvhc_id = ?,
           plan_secuencia_planificada = ?,
           plan_estado_pedido = 'ASIGNADO'
         WHERE plan_id = ?`,
        [
          conductorId,
          vehiculoId,
          pedido.secuencia,
          pedido.planId
        ]
      );
    }

    await connection.execute(
      `INSERT INTO auditoria (
         aud_fkuser_id,
         aud_entidad,
         aud_entidad_id,
         aud_accion,
         aud_datos_nuevos,
         aud_direccion_ip,
         aud_user_agent
       )
       VALUES (?, 'rutas', ?, 'CREAR', ?, ?, ?)`,
      [
        req.usuario.id,
        String(rutaId),
        JSON.stringify({
          codigoRuta,
          fechaRuta,
          conductorId,
          vehiculoId,
          pedidos: pedidosNormalizados
        }),
        req.ip || null,
        req.get('user-agent')?.slice(0, 500) || null
      ]
    );

    await connection.commit();

    return res.status(201).json({
      ok: true,
      mensaje: 'Ruta creada y pedidos asignados correctamente',
      ruta: {
        id: rutaId,
        codigo: codigoRuta,
        fecha: fechaRuta,
        conductorId,
        vehiculoId,
        estado: 'ASIGNADA',
        totalPedidos: pedidosNormalizados.length
      }
    });
  } catch (error) {
    await connection.rollback();

    console.error('Error creando la ruta:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo crear la ruta'
    });
  } finally {
    connection.release();
  }
}

async function listarRutas(req, res) {
  const fecha = req.query.fecha?.trim() || null;
  const estado = req.query.estado?.trim().toUpperCase() || null;
  const condiciones = [];
  const parametros = [];

  if (fecha && !fechaValida(fecha)) {
    return res.status(400).json({
      ok: false,
      mensaje: 'La fecha debe utilizar el formato AAAA-MM-DD'
    });
  }

  if (estado && !ESTADOS_RUTA.includes(estado)) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El estado de ruta no es válido'
    });
  }

  if (fecha) {
    condiciones.push('r.rut_fecha_ruta = ?');
    parametros.push(fecha);
  }

  if (estado) {
    condiciones.push('r.rut_estado = ?');
    parametros.push(estado);
  }

  const where = condiciones.length > 0
    ? `WHERE ${condiciones.join(' AND ')}`
    : '';

  try {
    const [rutas] = await pool.execute(
      `SELECT
         r.rut_id,
         r.rut_codigo,
         r.rut_fecha_ruta,
         r.rut_estado,
         r.rut_hora_inicio,
         r.rut_hora_fin,
         r.rut_observaciones,
         u.user_id AS conductor_id,
         CONCAT(u.user_nombre, ' ', u.user_apellido)
           AS conductor_nombre,
         v.vhc_id AS vehiculo_id,
         v.vhc_placa,
         COUNT(ar.asig_id) AS total_pedidos,
         SUM(ar.asig_estado = 'COMPLETADA') AS pedidos_completados,
         r.rut_creado_en
       FROM rutas AS r
       INNER JOIN usuarios AS u
         ON u.user_id = r.rut_fkconductor_id
       INNER JOIN vehiculos AS v
         ON v.vhc_id = r.rut_fkvhc_id
       LEFT JOIN asignaciones_ruta AS ar
         ON ar.asig_fkrut_id = r.rut_id
       ${where}
       GROUP BY
         r.rut_id,
         r.rut_codigo,
         r.rut_fecha_ruta,
         r.rut_estado,
         r.rut_hora_inicio,
         r.rut_hora_fin,
         r.rut_observaciones,
         u.user_id,
         u.user_nombre,
         u.user_apellido,
         v.vhc_id,
         v.vhc_placa,
         r.rut_creado_en
       ORDER BY r.rut_fecha_ruta DESC, r.rut_id DESC`,
      parametros
    );

    return res.status(200).json({
      ok: true,
      total: rutas.length,
      rutas
    });
  } catch (error) {
    console.error('Error consultando rutas:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudieron consultar las rutas'
    });
  }
}

async function obtenerRuta(req, res) {
  const rutaId = enteroPositivo(req.params.rutaId);

  if (!rutaId) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El identificador de la ruta no es válido'
    });
  }

  try {
    const [rutas] = await pool.execute(
      `SELECT
         r.*,
         u.user_nombre AS conductor_nombre,
         u.user_apellido AS conductor_apellido,
         u.user_email AS conductor_email,
         u.user_telefono AS conductor_telefono,
         v.vhc_placa,
         v.vhc_marca,
         v.vhc_modelo
       FROM rutas AS r
       INNER JOIN usuarios AS u
         ON u.user_id = r.rut_fkconductor_id
       INNER JOIN vehiculos AS v
         ON v.vhc_id = r.rut_fkvhc_id
       WHERE r.rut_id = ?
       LIMIT 1`,
      [rutaId]
    );

    if (rutas.length === 0) {
      return res.status(404).json({
        ok: false,
        mensaje: 'La ruta solicitada no existe'
      });
    }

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
       ORDER BY ar.asig_secuencia`,
      [rutaId]
    );

    return res.status(200).json({
      ok: true,
      ruta: rutas[0],
      pedidos
    });
  } catch (error) {
    console.error('Error consultando la ruta:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo consultar el detalle de la ruta'
    });
  }
}

module.exports = {
  crearRuta,
  listarRutas,
  obtenerRuta
};

