const { pool } = require('../config/database');

async function obtenerCatalogoAsignacionRuta(req, res) {
  try {
    const [conductores] = await pool.execute(
      `SELECT
         u.user_id AS id,
         u.user_nombre AS nombre,
         u.user_apellido AS apellido,
         u.user_telefono AS telefono
       FROM usuarios AS u
       INNER JOIN roles AS r
         ON r.rol_id = u.user_fkrol_id
       WHERE u.user_activo = TRUE
         AND r.rol_activo = TRUE
         AND r.rol_codigo = 'CONDUCTOR'
       ORDER BY u.user_nombre, u.user_apellido`
    );

    const [vehiculos] = await pool.execute(
      `SELECT
         vhc_id AS id,
         vhc_placa AS placa,
         vhc_marca AS marca,
         vhc_modelo AS modelo
       FROM vehiculos
       WHERE vhc_activo = TRUE
       ORDER BY vhc_placa`
    );

    return res.status(200).json({
      ok: true,
      conductores,
      vehiculos
    });
  } catch (error) {
    console.error('Error consultando catálogos de asignación:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudieron consultar los conductores y vehículos'
    });
  }
}

module.exports = {
  obtenerCatalogoAsignacionRuta
};
