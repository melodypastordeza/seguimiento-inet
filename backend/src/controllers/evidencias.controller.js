const fs = require('fs/promises');
const path = require('path');

const { pool } = require('../config/database');
const {
  carpetaEvidencias
} = require('../middleware/evidencia-upload.middleware');

async function eliminarArchivo(ruta) {
  if (!ruta) {
    return;
  }

  try {
    await fs.unlink(ruta);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('No se pudo eliminar el archivo:', error.message);
    }
  }
}

async function subirEvidencia(req, res) {
  const planId = Number.parseInt(req.params.planId, 10);
  const tipo = req.body?.tipo?.trim().toUpperCase();
  const descripcion = req.body?.descripcion?.trim() || null;
  const tiposPermitidos = ['FOTO', 'FIRMA', 'DOCUMENTO', 'OTRO'];

  if (!Number.isInteger(planId) || planId <= 0) {
    await eliminarArchivo(req.file?.path);

    return res.status(400).json({
      ok: false,
      mensaje: 'El identificador del pedido no es válido'
    });
  }

  if (!req.file) {
    return res.status(400).json({
      ok: false,
      mensaje: 'Debes seleccionar un archivo de evidencia'
    });
  }

  if (!tiposPermitidos.includes(tipo)) {
    await eliminarArchivo(req.file.path);

    return res.status(400).json({
      ok: false,
      mensaje: 'El tipo debe ser FOTO, FIRMA, DOCUMENTO u OTRO'
    });
  }

  if (
    ['FOTO', 'FIRMA'].includes(tipo) &&
    !req.file.mimetype.startsWith('image/')
  ) {
    await eliminarArchivo(req.file.path);

    return res.status(400).json({
      ok: false,
      mensaje: 'Las evidencias de tipo FOTO o FIRMA deben ser imágenes'
    });
  }

  if (descripcion && descripcion.length > 500) {
    await eliminarArchivo(req.file.path);

    return res.status(400).json({
      ok: false,
      mensaje: 'La descripción no puede superar los 500 caracteres'
    });
  }

  const connection = await pool.getConnection();

  try {
    const [asignaciones] = await connection.execute(
      `SELECT
         p.plan_id,
         p.plan_estado_pedido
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

    if (asignaciones.length === 0) {
      await eliminarArchivo(req.file.path);

      return res.status(404).json({
        ok: false,
        mensaje: 'El pedido no está asignado al conductor'
      });
    }

    const estadosPermitidos = [
      'EN_RUTA',
      'ENTREGADO',
      'RECHAZADO',
      'REPROGRAMADO'
    ];

    if (!estadosPermitidos.includes(
      asignaciones[0].plan_estado_pedido
    )) {
      await eliminarArchivo(req.file.path);

      return res.status(409).json({
        ok: false,
        mensaje: 'El pedido todavía no admite evidencias'
      });
    }

    await connection.beginTransaction();

    const urlInterna = `uploads/evidencias/${req.file.filename}`;

    const [resultado] = await connection.execute(
      `INSERT INTO evidencias (
         evi_fkplan_id,
         evi_fkusuario_id,
         evi_tipo,
         evi_archivo_nombre,
         evi_archivo_url,
         evi_mime_type,
         evi_descripcion
       )
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        planId,
        req.usuario.id,
        tipo,
        req.file.originalname.substring(0, 255),
        urlInterna,
        req.file.mimetype,
        descripcion
      ]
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
       VALUES (?, 'evidencias', ?, 'CREAR', ?, ?, ?)`,
      [
        req.usuario.id,
        String(resultado.insertId),
        JSON.stringify({
          planId,
          tipo,
          nombre: req.file.originalname,
          mimeType: req.file.mimetype
        }),
        req.ip || null,
        req.get('user-agent')?.slice(0, 500) || null
      ]
    );

    await connection.commit();

    return res.status(201).json({
      ok: true,
      mensaje: 'Evidencia registrada correctamente',
      evidencia: {
        id: resultado.insertId,
        planId,
        tipo,
        nombre: req.file.originalname,
        mimeType: req.file.mimetype,
        descripcion,
        archivoUrl: `/api/evidencias/${resultado.insertId}/archivo`
      }
    });
  } catch (error) {
    await connection.rollback();
    await eliminarArchivo(req.file?.path);

    console.error('Error registrando la evidencia:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo registrar la evidencia'
    });
  } finally {
    connection.release();
  }
}

async function descargarEvidencia(req, res) {
  const evidenciaId = Number.parseInt(req.params.evidenciaId, 10);

  if (!Number.isInteger(evidenciaId) || evidenciaId <= 0) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El identificador de la evidencia no es válido'
    });
  }

  try {
    const [evidencias] = await pool.execute(
      `SELECT
         e.evi_id,
         e.evi_fkplan_id,
         e.evi_archivo_nombre,
         e.evi_archivo_url,
         e.evi_mime_type
       FROM evidencias AS e
       WHERE e.evi_id = ?
       LIMIT 1`,
      [evidenciaId]
    );

    if (evidencias.length === 0) {
      return res.status(404).json({
        ok: false,
        mensaje: 'La evidencia solicitada no existe'
      });
    }

    const evidencia = evidencias[0];

    if (req.usuario.rol === 'CONDUCTOR') {
      const [accesos] = await pool.execute(
        `SELECT ar.asig_id
         FROM asignaciones_ruta AS ar
         INNER JOIN rutas AS r
           ON r.rut_id = ar.asig_fkrut_id
         WHERE ar.asig_fkplan_id = ?
           AND r.rut_fkconductor_id = ?
           AND ar.asig_estado <> 'RETIRADA'
         LIMIT 1`,
        [evidencia.evi_fkplan_id, req.usuario.id]
      );

      if (accesos.length === 0) {
        return res.status(403).json({
          ok: false,
          mensaje: 'No tienes acceso a esta evidencia'
        });
      }
    }

    const nombreFisico = path.basename(evidencia.evi_archivo_url);
    const rutaArchivo = path.join(carpetaEvidencias, nombreFisico);

    try {
      await fs.access(rutaArchivo);
    } catch {
      return res.status(404).json({
        ok: false,
        mensaje: 'El archivo físico de la evidencia no está disponible'
      });
    }

    res.setHeader('Content-Type', evidencia.evi_mime_type);
    res.setHeader(
      'Content-Disposition',
      `inline; filename*=UTF-8''${encodeURIComponent(
        evidencia.evi_archivo_nombre
      )}`
    );

    return res.sendFile(rutaArchivo);
  } catch (error) {
    console.error('Error descargando la evidencia:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo descargar la evidencia'
    });
  }
}

module.exports = {
  subirEvidencia,
  descargarEvidencia
};

