const path = require('path');

const { pool } = require('../config/database');

const {
  analizarExcel
} = require('../services/planificacion-import.service');

const {
  procesarImportacion
} = require('../services/planificacion-procesar.service');

function validarArchivoRecibido(req, res) {
  if (!req.file) {
    res.status(400).json({
      ok: false,
      mensaje: 'Debes seleccionar un archivo Excel'
    });

    return false;
  }

  const extension = path
    .extname(req.file.originalname)
    .toLowerCase();

  if (extension !== '.xlsx') {
    res.status(400).json({
      ok: false,
      mensaje: 'Solo se admiten archivos con extensión .xlsx'
    });

    return false;
  }

  return true;
}

async function validarArchivo(req, res) {
  if (!validarArchivoRecibido(req, res)) {
    return;
  }

  try {
    const resultado = await analizarExcel(req.file.buffer);

    if (!resultado) {
      return res.status(422).json({
        ok: false,
        mensaje: 'No se encontró una hoja con la estructura de planificación'
      });
    }

    if (resultado.faltantes.length > 0) {
      return res.status(422).json({
        ok: false,
        mensaje: 'El archivo no contiene todas las columnas obligatorias',
        hoja: resultado.hoja,
        filaEncabezados: resultado.filaEncabezados,
        columnasFaltantes: resultado.faltantes,
        totalFilasDetectadas: resultado.totalFilas
      });
    }

    return res.status(200).json({
      ok: true,
      mensaje: 'La estructura del archivo es válida',
      hoja: resultado.hoja,
      filaEncabezados: resultado.filaEncabezados,
      totalFilasDetectadas: resultado.totalFilas,
      columnasDetectadas: Object.keys(resultado.columnas)
    });
  } catch (error) {
    console.error('Error analizando el Excel:', error.message);

    return res.status(422).json({
      ok: false,
      mensaje: 'No fue posible leer el archivo Excel'
    });
  }
}

async function importarArchivo(req, res) {
  if (!validarArchivoRecibido(req, res)) {
    return;
  }

  try {
    const resultado = await procesarImportacion({
      buffer: req.file.buffer,
      nombreArchivo: req.file.originalname,
      usuarioId: req.usuario.id,
      tipoCarga: req.body?.tipoCarga || 'NUEVA'
    });

    return res.status(201).json({
      ok: true,
      mensaje: resultado.filasConError > 0
        ? 'La planificación fue procesada con observaciones'
        : 'La planificación fue importada correctamente',
      resultado
    });
  } catch (error) {
    console.error('Error importando la planificación:', error.message);

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : 'No fue posible importar la planificación'
    });
  }
}

async function listarCargas(req, res) {
  const pagina = Math.max(
    Number.parseInt(req.query.pagina, 10) || 1,
    1
  );

  const limite = Math.min(
    Math.max(Number.parseInt(req.query.limite, 10) || 20, 1),
    100
  );

  const desplazamiento = (pagina - 1) * limite;

  try {
    const [[conteo]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM cargas_planificacion`
    );

    const [cargas] = await pool.execute(
      `SELECT
         cp.cp_id,
         cp.cp_codigo,
         cp.cp_tipo_carga,
         cp.cp_estado,
         cp.cp_archivo_nombre,
         cp.cp_periodo_desde,
         cp.cp_periodo_hasta,
         cp.cp_total_filas,
         cp.cp_filas_insertadas,
         cp.cp_filas_actualizadas,
         cp.cp_filas_con_error,
         cp.cp_mensaje_resultado,
         cp.cp_iniciado_en,
         cp.cp_finalizado_en,
         u.user_id AS usuario_id,
         CONCAT(u.user_nombre, ' ', u.user_apellido)
           AS usuario_nombre
       FROM cargas_planificacion AS cp
       INNER JOIN usuarios AS u
         ON u.user_id = cp.cp_usuario_carga_id
       ORDER BY cp.cp_id DESC
       LIMIT ? OFFSET ?`,
      [limite, desplazamiento]
    );

    return res.status(200).json({
      ok: true,
      paginacion: {
        pagina,
        limite,
        total: Number(conteo.total),
        totalPaginas: Math.ceil(Number(conteo.total) / limite)
      },
      cargas
    });
  } catch (error) {
    console.error('Error consultando cargas:', error.message);

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo consultar el historial de cargas'
    });
  }
}

async function listarErroresCarga(req, res) {
  const cargaId = Number.parseInt(req.params.cargaId, 10);

  if (!Number.isInteger(cargaId) || cargaId <= 0) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El identificador de la carga no es válido'
    });
  }

  try {
    const [cargas] = await pool.execute(
      `SELECT
         cp_id,
         cp_codigo,
         cp_estado,
         cp_archivo_nombre,
         cp_filas_con_error
       FROM cargas_planificacion
       WHERE cp_id = ?
       LIMIT 1`,
      [cargaId]
    );

    if (cargas.length === 0) {
      return res.status(404).json({
        ok: false,
        mensaje: 'La carga solicitada no existe'
      });
    }

    const [errores] = await pool.execute(
      `SELECT
         error_id,
         error_numero_fila,
         error_orden_venta,
         error_numero_guia,
         error_campo_error,
         error_valor_recibido,
         error_codigo_error,
         error_mensaje_error,
         error_fila_original,
         error_creado_en
       FROM errores_importacion
       WHERE error_fkcarga_id = ?
       ORDER BY error_numero_fila, error_id`,
      [cargaId]
    );

    return res.status(200).json({
      ok: true,
      carga: cargas[0],
      totalErrores: errores.length,
      errores
    });
  } catch (error) {
    console.error(
      'Error consultando errores de la carga:',
      error.message
    );

    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudieron consultar los errores de la carga'
    });
  }
}

module.exports = {
  validarArchivo,
  importarArchivo,
  listarCargas,
  listarErroresCarga
};

