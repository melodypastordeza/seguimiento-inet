const { pool } = require('../config/database');

const ACCIONES = ['CREAR', 'ACTUALIZAR', 'ELIMINAR', 'INICIAR_SESION', 'IMPORTAR'];

function enteroPositivo(valor, predeterminado = null) {
  const numero = Number.parseInt(valor, 10);
  return Number.isInteger(numero) && numero > 0 ? numero : predeterminado;
}

function fechaValida(valor) {
  if (!valor) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().substring(0, 10) === valor;
}

async function listarAuditoria(req, res) {
  const pagina = enteroPositivo(req.query.pagina, 1);
  const limite = Math.min(enteroPositivo(req.query.limite, 25), 100);
  const desplazamiento = (pagina - 1) * limite;
  const fechaDesde = req.query.fechaDesde?.trim() || null;
  const fechaHasta = req.query.fechaHasta?.trim() || null;
  const entidad = req.query.entidad?.trim() || null;
  const accion = req.query.accion?.trim().toUpperCase() || null;
  const usuarioId = req.query.usuarioId ? enteroPositivo(req.query.usuarioId) : null;
  const busqueda = req.query.busqueda?.trim() || null;

  if (!fechaValida(fechaDesde) || !fechaValida(fechaHasta)) {
    return res.status(400).json({ ok: false, mensaje: 'Las fechas deben utilizar el formato AAAA-MM-DD' });
  }

  if (fechaDesde && fechaHasta && fechaHasta < fechaDesde) {
    return res.status(400).json({ ok: false, mensaje: 'La fecha final no puede ser anterior a la inicial' });
  }

  if (accion && !ACCIONES.includes(accion)) {
    return res.status(400).json({ ok: false, mensaje: 'La acción de auditoría no es válida' });
  }

  if (req.query.usuarioId && !usuarioId) {
    return res.status(400).json({ ok: false, mensaje: 'El usuario seleccionado no es válido' });
  }

  const condiciones = [];
  const parametros = [];

  if (fechaDesde) { condiciones.push('a.aud_fecha_evento >= ?'); parametros.push(`${fechaDesde} 00:00:00`); }
  if (fechaHasta) { condiciones.push('a.aud_fecha_evento < DATE_ADD(?, INTERVAL 1 DAY)'); parametros.push(fechaHasta); }
  if (entidad) { condiciones.push('a.aud_entidad = ?'); parametros.push(entidad); }
  if (accion) { condiciones.push('a.aud_accion = ?'); parametros.push(accion); }
  if (usuarioId) { condiciones.push('a.aud_fkuser_id = ?'); parametros.push(usuarioId); }
  if (busqueda) {
    condiciones.push(`(a.aud_entidad_id LIKE ? OR u.user_nombre LIKE ? OR u.user_apellido LIKE ? OR u.user_email LIKE ?)`);
    const patron = `%${busqueda}%`;
    parametros.push(patron, patron, patron, patron);
  }

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

  try {
    const [[conteo]] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM auditoria AS a
       LEFT JOIN usuarios AS u ON u.user_id = a.aud_fkuser_id
       ${where}`,
      parametros
    );

    const [eventos] = await pool.execute(
      `SELECT
         a.aud_id,
         a.aud_entidad,
         a.aud_entidad_id,
         a.aud_accion,
         a.aud_datos_anteriores,
         a.aud_datos_nuevos,
         a.aud_direccion_ip,
         a.aud_user_agent,
         a.aud_fecha_evento,
         u.user_id,
         CONCAT(u.user_nombre, ' ', u.user_apellido) AS usuario_nombre,
         u.user_email
       FROM auditoria AS a
       LEFT JOIN usuarios AS u ON u.user_id = a.aud_fkuser_id
       ${where}
       ORDER BY a.aud_fecha_evento DESC, a.aud_id DESC
       LIMIT ? OFFSET ?`,
      [...parametros, limite, desplazamiento]
    );

    const [usuarios] = await pool.execute(
      `SELECT user_id AS id, CONCAT(user_nombre, ' ', user_apellido) AS nombre
       FROM usuarios ORDER BY user_nombre, user_apellido`
    );

    const [entidades] = await pool.execute(
      `SELECT DISTINCT aud_entidad AS entidad
       FROM auditoria ORDER BY aud_entidad`
    );

    const total = Number(conteo.total || 0);

    return res.status(200).json({
      ok: true,
      paginacion: { pagina, limite, total, totalPaginas: Math.ceil(total / limite) },
      eventos,
      catalogos: { usuarios, entidades: entidades.map((fila) => fila.entidad), acciones: ACCIONES }
    });
  } catch (error) {
    console.error('Error consultando auditoría:', error.message);
    return res.status(500).json({ ok: false, mensaje: 'No se pudo consultar la auditoría' });
  }
}

module.exports = { listarAuditoria };
