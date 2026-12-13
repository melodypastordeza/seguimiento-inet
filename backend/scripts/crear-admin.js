require('dotenv').config();

const bcrypt = require('bcryptjs');
const { pool } = require('../src/config/database');

async function crearAdministrador() {
  const {
    ADMIN_NOMBRE,
    ADMIN_APELLIDO,
    ADMIN_EMAIL,
    ADMIN_PASSWORD
  } = process.env;

  if (
    !ADMIN_NOMBRE ||
    !ADMIN_APELLIDO ||
    !ADMIN_EMAIL ||
    !ADMIN_PASSWORD
  ) {
    throw new Error(
      'Faltan los datos ADMIN_NOMBRE, ADMIN_APELLIDO, ' +
      'ADMIN_EMAIL o ADMIN_PASSWORD en el archivo .env'
    );
  }

  if (ADMIN_PASSWORD.length < 10) {
    throw new Error(
      'La contraseña debe tener como mínimo 10 caracteres'
    );
  }

  const emailNormalizado = ADMIN_EMAIL.trim().toLowerCase();

  const [roles] = await pool.execute(
    `SELECT rol_id
       FROM roles
      WHERE rol_codigo = ?
        AND rol_activo = TRUE
      LIMIT 1`,
    ['ADMIN_TI']
  );

  if (roles.length === 0) {
    throw new Error('No existe el rol activo ADMIN_TI');
  }

  const [usuariosExistentes] = await pool.execute(
    `SELECT user_id
       FROM usuarios
      WHERE user_email = ?
      LIMIT 1`,
    [emailNormalizado]
  );

  if (usuariosExistentes.length > 0) {
    throw new Error(
      'Ya existe un usuario registrado con ese correo'
    );
  }

  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);

  const [resultado] = await pool.execute(
    `INSERT INTO usuarios (
       user_fkrol_id,
       user_nombre,
       user_apellido,
       user_email,
       user_password_hash,
       user_activo
     )
     VALUES (?, ?, ?, ?, ?, TRUE)`,
    [
      roles[0].rol_id,
      ADMIN_NOMBRE.trim(),
      ADMIN_APELLIDO.trim(),
      emailNormalizado,
      passwordHash
    ]
  );

  console.log('Administrador creado correctamente');
  console.log(`ID generado: ${resultado.insertId}`);
  console.log(`Correo: ${emailNormalizado}`);
}

crearAdministrador()
  .catch((error) => {
    console.error('No se pudo crear el administrador');
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });