const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const { pool } = require('../config/database');

async function iniciarSesion(req, res) {
  const { email, password } = req.body || {};

  if (
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !email.trim() ||
    !password
  ) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El correo y la contraseña son obligatorios'
    });
  }

  try {
    const emailNormalizado = email.trim().toLowerCase();

    const [usuarios] = await pool.execute(
      `SELECT
         u.user_id,
         u.user_nombre,
         u.user_apellido,
         u.user_email,
         u.user_password_hash,
         u.user_clave_temporal,
         u.user_activo,
         r.rol_codigo,
         r.rol_nombre,
         r.rol_activo
       FROM usuarios AS u
       INNER JOIN roles AS r
         ON r.rol_id = u.user_fkrol_id
       WHERE u.user_email = ?
       LIMIT 1`,
      [emailNormalizado]
    );

    if (usuarios.length === 0) {
      return res.status(401).json({
        ok: false,
        mensaje: 'Correo o contraseña incorrectos'
      });
    }

    const usuario = usuarios[0];

    if (!usuario.user_password_hash) {
      return res.status(401).json({
        ok: false,
        mensaje: 'Correo o contraseña incorrectos'
      });
    }

    const passwordCorrecto = await bcrypt.compare(
      password,
      usuario.user_password_hash
    );

    if (!passwordCorrecto) {
      return res.status(401).json({
        ok: false,
        mensaje: 'Correo o contraseña incorrectos'
      });
    }

    if (!usuario.user_activo || !usuario.rol_activo) {
      return res.status(403).json({
        ok: false,
        mensaje: 'El usuario no se encuentra activo'
      });
    }

    const token = jwt.sign(
      {
        sub: String(usuario.user_id),
        rol: usuario.rol_codigo
      },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN || '8h',
        issuer: 'seguimiento-inet-api',
        audience: 'seguimiento-inet-app'
      }
    );

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      await connection.execute(
        `UPDATE usuarios
         SET user_ultimo_acceso = CURRENT_TIMESTAMP(3)
         WHERE user_id = ?`,
        [usuario.user_id]
      );

      await connection.execute(
        `INSERT INTO auditoria (
           aud_fkuser_id,
           aud_entidad,
           aud_entidad_id,
           aud_accion,
           aud_direccion_ip,
           aud_user_agent
         )
         VALUES (?, 'usuarios', ?, 'INICIAR_SESION', ?, ?)`,
        [
          usuario.user_id,
          String(usuario.user_id),
          req.ip || null,
          req.get('user-agent')?.slice(0, 500) || null
        ]
      );

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    return res.status(200).json({
      ok: true,
      mensaje: 'Inicio de sesión correcto',
      token,
      usuario: {
        id: usuario.user_id,
        nombre: usuario.user_nombre,
        apellido: usuario.user_apellido,
        email: usuario.user_email,
        rol: usuario.rol_codigo,
        rolNombre: usuario.rol_nombre,
        claveTemporal: Boolean(usuario.user_clave_temporal)
      }
    });
  } catch (error) {
    console.error('Error durante el inicio de sesión:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo procesar el inicio de sesión'
    });
  }
}

async function obtenerPerfil(req, res) {
  try {
    const [usuarios] = await pool.execute(
      `SELECT
         u.user_id,
         u.user_nombre,
         u.user_apellido,
         u.user_email,
         u.user_telefono,
         u.user_ultimo_acceso,
         u.user_clave_temporal,
         u.user_clave_actualizada_en,
         r.rol_codigo,
         r.rol_nombre
       FROM usuarios AS u
       INNER JOIN roles AS r
         ON r.rol_id = u.user_fkrol_id
       WHERE u.user_id = ?
         AND u.user_activo = TRUE
         AND r.rol_activo = TRUE
       LIMIT 1`,
      [req.usuario.id]
    );

    if (usuarios.length === 0) {
      return res.status(403).json({
        ok: false,
        mensaje: 'El usuario ya no se encuentra activo'
      });
    }

    return res.status(200).json({
      ok: true,
      usuario: usuarios[0]
    });
  } catch (error) {
    console.error('Error obteniendo el perfil:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo obtener el perfil'
    });
  }
}

async function cambiarPassword(req, res) {
  const { passwordActual, passwordNueva } = req.body || {};

  if (
    typeof passwordActual !== 'string' ||
    typeof passwordNueva !== 'string' ||
    !passwordActual ||
    !passwordNueva
  ) {
    return res.status(400).json({
      ok: false,
      mensaje: 'La contraseña actual y la nueva son obligatorias'
    });
  }

  if (passwordNueva.length < 10) {
    return res.status(400).json({
      ok: false,
      mensaje: 'La nueva contraseña debe tener como mínimo 10 caracteres'
    });
  }

  if (passwordActual === passwordNueva) {
    return res.status(400).json({
      ok: false,
      mensaje: 'La nueva contraseña debe ser diferente de la actual'
    });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [usuarios] = await connection.execute(
      `SELECT user_password_hash
       FROM usuarios
       WHERE user_id = ?
         AND user_activo = TRUE
       LIMIT 1
       FOR UPDATE`,
      [req.usuario.id]
    );

    if (usuarios.length === 0) {
      await connection.rollback();

      return res.status(403).json({
        ok: false,
        mensaje: 'El usuario no se encuentra activo'
      });
    }

    const passwordCorrecto = await bcrypt.compare(
      passwordActual,
      usuarios[0].user_password_hash
    );

    if (!passwordCorrecto) {
      await connection.rollback();

      return res.status(401).json({
        ok: false,
        mensaje: 'La contraseña actual es incorrecta'
      });
    }

    const passwordHash = await bcrypt.hash(passwordNueva, 12);

    await connection.execute(
      `UPDATE usuarios
       SET
         user_password_hash = ?,
         user_clave_temporal = FALSE,
         user_clave_actualizada_en = CURRENT_TIMESTAMP(3)
       WHERE user_id = ?`,
      [passwordHash, req.usuario.id]
    );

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
       VALUES (?, 'usuarios', ?, 'ACTUALIZAR', ?, ?, ?)`,
      [
        req.usuario.id,
        String(req.usuario.id),
        JSON.stringify({
          claveTemporal: false,
          claveActualizada: true
        }),
        req.ip || null,
        req.get('user-agent')?.slice(0, 500) || null
      ]
    );

    await connection.commit();

    return res.status(200).json({
      ok: true,
      mensaje: 'Contraseña actualizada correctamente'
    });
  } catch (error) {
    await connection.rollback();

    console.error('Error cambiando la contraseña:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo actualizar la contraseña'
    });
  } finally {
    connection.release();
  }
}

module.exports = {
  iniciarSesion,
  obtenerPerfil,
  cambiarPassword
};