const bcrypt = require('bcryptjs');

const { pool } = require('../config/database');

async function listarUsuarios(req, res) {
  try {
    const [usuarios] = await pool.execute(
      `SELECT
         u.user_id,
         u.user_nombre,
         u.user_apellido,
         u.user_email,
         u.user_telefono,
         u.user_activo,
         u.user_ultimo_acceso,
         u.user_creado_en,
         r.rol_codigo,
         r.rol_nombre
       FROM usuarios AS u
       INNER JOIN roles AS r
         ON r.rol_id = u.user_fkrol_id
       ORDER BY u.user_nombre, u.user_apellido`
    );

    return res.status(200).json({
      ok: true,
      total: usuarios.length,
      usuarios
    });
  } catch (error) {
    console.error('Error listando usuarios:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudieron consultar los usuarios'
    });
  }
}

async function crearUsuario(req, res) {
  const {
    nombre,
    apellido,
    email,
    password,
    telefono,
    rolCodigo
  } = req.body;

  if (
    typeof nombre !== 'string' ||
    typeof apellido !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    typeof rolCodigo !== 'string' ||
    !nombre.trim() ||
    !apellido.trim() ||
    !email.trim() ||
    !rolCodigo.trim()
  ) {
    return res.status(400).json({
      ok: false,
      mensaje: 'Nombre, apellido, correo, contraseña y rol son obligatorios'
    });
  }

  if (password.length < 10) {
    return res.status(400).json({
      ok: false,
      mensaje: 'La contraseña debe tener como mínimo 10 caracteres'
    });
  }

  const emailNormalizado = email.trim().toLowerCase();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [roles] = await connection.execute(
      `SELECT rol_id, rol_codigo, rol_nombre
       FROM roles
       WHERE rol_codigo = ?
         AND rol_activo = TRUE
       LIMIT 1`,
      [rolCodigo.trim().toUpperCase()]
    );

    if (roles.length === 0) {
      await connection.rollback();

      return res.status(400).json({
        ok: false,
        mensaje: 'El rol indicado no existe o no está activo'
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const [resultado] = await connection.execute(
      `INSERT INTO usuarios (
         user_fkrol_id,
         user_nombre,
         user_apellido,
         user_email,
         user_password_hash,
         user_telefono,
         user_activo
       )
       VALUES (?, ?, ?, ?, ?, ?, TRUE)`,
      [
        roles[0].rol_id,
        nombre.trim(),
        apellido.trim(),
        emailNormalizado,
        passwordHash,
        telefono?.trim() || null
      ]
    );

    const nuevoUsuario = {
      id: resultado.insertId,
      nombre: nombre.trim(),
      apellido: apellido.trim(),
      email: emailNormalizado,
      telefono: telefono?.trim() || null,
      rol: roles[0].rol_codigo,
      activo: true
    };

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
       VALUES (?, 'usuarios', ?, 'CREAR', ?, ?, ?)`,
      [
        req.usuario.id,
        String(resultado.insertId),
        JSON.stringify(nuevoUsuario),
        req.ip || null,
        req.get('user-agent')?.slice(0, 500) || null
      ]
    );

    await connection.commit();

    return res.status(201).json({
      ok: true,
      mensaje: 'Usuario creado correctamente',
      usuario: nuevoUsuario
    });
  } catch (error) {
    await connection.rollback();

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        ok: false,
        mensaje: 'Ya existe un usuario registrado con ese correo'
      });
    }

    console.error('Error creando usuario:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo crear el usuario'
    });
  } finally {
    connection.release();
  }
}

module.exports = {
  listarUsuarios,
  crearUsuario
};