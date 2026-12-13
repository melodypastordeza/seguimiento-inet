const { pool } = require('../config/database');

async function actualizarEstadoUsuario(req, res) {
  const usuarioId = Number.parseInt(req.params.usuarioId, 10);
  const activo = req.body?.activo;

  if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
    return res.status(400).json({ ok: false, mensaje: 'El identificador del usuario no es válido' });
  }

  if (typeof activo !== 'boolean') {
    return res.status(400).json({ ok: false, mensaje: 'El estado activo debe ser verdadero o falso' });
  }

  if (usuarioId === req.usuario.id && !activo) {
    return res.status(409).json({ ok: false, mensaje: 'No puedes desactivar tu propia cuenta' });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [usuarios] = await connection.execute(
      `SELECT u.user_id, u.user_activo, r.rol_codigo
       FROM usuarios AS u
       INNER JOIN roles AS r ON r.rol_id = u.user_fkrol_id
       WHERE u.user_id = ?
       LIMIT 1
       FOR UPDATE`,
      [usuarioId]
    );

    if (usuarios.length === 0) {
      await connection.rollback();
      return res.status(404).json({ ok: false, mensaje: 'El usuario solicitado no existe' });
    }

    const usuario = usuarios[0];

    if (!activo && usuario.rol_codigo === 'ADMIN_TI') {
      const [[conteo]] = await connection.execute(
        `SELECT COUNT(*) AS total
         FROM usuarios AS u
         INNER JOIN roles AS r ON r.rol_id = u.user_fkrol_id
         WHERE u.user_activo = TRUE
           AND r.rol_codigo = 'ADMIN_TI'`
      );

      if (Number(conteo.total) <= 1) {
        await connection.rollback();
        return res.status(409).json({ ok: false, mensaje: 'Debe permanecer al menos un administrador TI activo' });
      }
    }

    const estadoAnterior = Boolean(usuario.user_activo);

    if (estadoAnterior === activo) {
      await connection.rollback();
      return res.status(200).json({ ok: true, mensaje: `El usuario ya se encuentra ${activo ? 'activo' : 'inactivo'}` });
    }

    await connection.execute(
      `UPDATE usuarios SET user_activo = ? WHERE user_id = ?`,
      [activo, usuarioId]
    );

    await connection.execute(
      `INSERT INTO auditoria (
         aud_fkuser_id, aud_entidad, aud_entidad_id, aud_accion,
         aud_datos_anteriores, aud_datos_nuevos,
         aud_direccion_ip, aud_user_agent
       ) VALUES (?, 'usuarios', ?, 'ACTUALIZAR', ?, ?, ?, ?)`,
      [
        req.usuario.id,
        String(usuarioId),
        JSON.stringify({ activo: estadoAnterior }),
        JSON.stringify({ activo }),
        req.ip || null,
        req.get('user-agent')?.slice(0, 500) || null
      ]
    );

    await connection.commit();

    return res.status(200).json({
      ok: true,
      mensaje: `Usuario ${activo ? 'activado' : 'desactivado'} correctamente`,
      usuario: { id: usuarioId, activo }
    });
  } catch (error) {
    await connection.rollback();
    console.error('Error actualizando el estado del usuario:', error.message);
    return res.status(500).json({ ok: false, mensaje: 'No se pudo actualizar el estado del usuario' });
  } finally {
    connection.release();
  }
}

module.exports = { actualizarEstadoUsuario };
