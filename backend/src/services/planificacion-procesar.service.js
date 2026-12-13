const crypto = require('crypto');
const ExcelJS = require('exceljs');

const { pool } = require('../config/database');
const {
  analizarExcel
} = require('./planificacion-import.service');

function obtenerValorCelda(celda) {
  const valor = celda.value;

  if (
    valor &&
    typeof valor === 'object' &&
    Object.prototype.hasOwnProperty.call(valor, 'result')
  ) {
    return valor.result;
  }

  if (valor?.richText) {
    return valor.richText
      .map((fragmento) => fragmento.text)
      .join('');
  }

  if (valor?.text) {
    return valor.text;
  }

  return valor;
}

function convertirTexto(valor) {
  if (valor === null || valor === undefined) {
    return '';
  }

  return String(valor).trim();
}

function convertirFecha(valor) {
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    const anio = valor.getUTCFullYear();
    const mes = String(valor.getUTCMonth() + 1).padStart(2, '0');
    const dia = String(valor.getUTCDate()).padStart(2, '0');

    return `${anio}-${mes}-${dia}`;
  }

  if (typeof valor === 'number' && Number.isFinite(valor)) {
    const milisegundos = Math.round(
      (valor - 25569) * 86400 * 1000
    );

    return convertirFecha(new Date(milisegundos));
  }

  const texto = convertirTexto(valor);

  if (/^\d{4}-\d{2}-\d{2}/.test(texto)) {
    return texto.substring(0, 10);
  }

  const coincidencia = texto.match(
    /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/
  );

  if (!coincidencia) {
    return null;
  }

  const dia = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const anio = Number(coincidencia[3]);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));

  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() + 1 !== mes ||
    fecha.getUTCDate() !== dia
  ) {
    return null;
  }

  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function convertirMonto(valor) {
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    return Math.round(valor * 100) / 100;
  }

  let texto = convertirTexto(valor)
    .replace(/S\//gi, '')
    .replace(/\s/g, '');

  if (!texto) {
    return null;
  }

  const ultimaComa = texto.lastIndexOf(',');
  const ultimoPunto = texto.lastIndexOf('.');

  if (ultimaComa > -1 && ultimoPunto > -1) {
    if (ultimaComa > ultimoPunto) {
      texto = texto.replace(/\./g, '').replace(',', '.');
    } else {
      texto = texto.replace(/,/g, '');
    }
  } else if (ultimaComa > -1) {
    texto = texto.replace(',', '.');
  }

  texto = texto.replace(/[^0-9.-]/g, '');

  const monto = Number(texto);

  if (!Number.isFinite(monto)) {
    return null;
  }

  return Math.round(monto * 100) / 100;
}

function generarCodigoCarga() {
  const ahora = new Date();
  const fecha = [
    ahora.getFullYear(),
    String(ahora.getMonth() + 1).padStart(2, '0'),
    String(ahora.getDate()).padStart(2, '0')
  ].join('');

  const aleatorio = crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase();

  return `CAR-${fecha}-${aleatorio}`;
}

function normalizarPlaca(valor) {
  const placa = convertirTexto(valor)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

  return placa || null;
}

function valorParaError(valor) {
  if (valor === null || valor === undefined) {
    return null;
  }

  if (valor instanceof Date) {
    return valor.toISOString();
  }

  if (typeof valor === 'object') {
    return JSON.stringify(valor);
  }

  return String(valor);
}

function extraerFila(fila, columnas) {
  const obtener = (campo) => {
    if (!columnas[campo]) {
      return null;
    }

    return obtenerValorCelda(fila.getCell(columnas[campo]));
  };

  return {
    fechaDespacho: obtener('fechaDespacho'),
    placa: obtener('placa'),
    ordenVenta: obtener('ordenVenta'),
    numeroGuia: obtener('numeroGuia'),
    codigoCliente: obtener('codigoCliente'),
    razonSocial: obtener('razonSocial'),
    direccionEntrega: obtener('direccionEntrega'),
    referenciaEntrega: obtener('referenciaEntrega'),
    montoDespacho: obtener('montoDespacho'),
    observaciones: obtener('observaciones')
  };
}

function filaEstaVacia(filaOriginal) {
  return Object.values(filaOriginal).every((valor) => {
    return valor === null ||
      valor === undefined ||
      convertirTexto(valor) === '';
  });
}

function validarFila(filaOriginal) {
  const errores = [];

  const datos = {
    fechaDespacho: convertirFecha(filaOriginal.fechaDespacho),
    placa: normalizarPlaca(filaOriginal.placa),
    ordenVenta: convertirTexto(filaOriginal.ordenVenta),
    numeroGuia: convertirTexto(filaOriginal.numeroGuia),
    codigoCliente: convertirTexto(
      filaOriginal.codigoCliente
    ).toUpperCase(),
    razonSocial: convertirTexto(filaOriginal.razonSocial),
    direccionEntrega: convertirTexto(
      filaOriginal.direccionEntrega
    ),
    referenciaEntrega:
      convertirTexto(filaOriginal.referenciaEntrega) || null,
    montoDespacho: convertirMonto(filaOriginal.montoDespacho),
    observaciones:
      convertirTexto(filaOriginal.observaciones) || null
  };

  function agregarError(campo, valor, codigo, mensaje) {
    errores.push({
      campo,
      valor: valorParaError(valor),
      codigo,
      mensaje
    });
  }

  if (!datos.fechaDespacho) {
    agregarError(
      'Fecha de despacho',
      filaOriginal.fechaDespacho,
      'FECHA_INVALIDA',
      'La fecha de despacho es obligatoria o tiene un formato inválido'
    );
  }

  if (!datos.ordenVenta) {
    agregarError(
      'OV',
      filaOriginal.ordenVenta,
      'OV_REQUERIDA',
      'La orden de venta es obligatoria'
    );
  } else if (datos.ordenVenta.length > 40) {
    agregarError(
      'OV',
      filaOriginal.ordenVenta,
      'OV_LONGITUD',
      'La orden de venta supera los 40 caracteres'
    );
  }

  if (!datos.numeroGuia) {
    agregarError(
      'Número Guía',
      filaOriginal.numeroGuia,
      'GUIA_REQUERIDA',
      'El número de guía es obligatorio'
    );
  } else if (datos.numeroGuia.length > 50) {
    agregarError(
      'Número Guía',
      filaOriginal.numeroGuia,
      'GUIA_LONGITUD',
      'El número de guía supera los 50 caracteres'
    );
  }

  if (!/^C\d{11}$/.test(datos.codigoCliente)) {
    agregarError(
      'Código Cliente',
      filaOriginal.codigoCliente,
      'CLIENTE_FORMATO',
      'El código del cliente debe ser C seguido de los 11 dígitos del RUC'
    );
  }

  if (!datos.razonSocial) {
    agregarError(
      'Razón Social',
      filaOriginal.razonSocial,
      'RAZON_SOCIAL_REQUERIDA',
      'La razón social es obligatoria'
    );
  } else if (datos.razonSocial.length > 200) {
    agregarError(
      'Razón Social',
      filaOriginal.razonSocial,
      'RAZON_SOCIAL_LONGITUD',
      'La razón social supera los 200 caracteres'
    );
  }

  if (!datos.direccionEntrega) {
    agregarError(
      'Dirección Entrega',
      filaOriginal.direccionEntrega,
      'DIRECCION_REQUERIDA',
      'La dirección de entrega es obligatoria'
    );
  } else if (datos.direccionEntrega.length > 350) {
    agregarError(
      'Dirección Entrega',
      filaOriginal.direccionEntrega,
      'DIRECCION_LONGITUD',
      'La dirección de entrega supera los 350 caracteres'
    );
  }

  if (
    datos.referenciaEntrega &&
    datos.referenciaEntrega.length > 300
  ) {
    agregarError(
      'Referencia Entrega',
      filaOriginal.referenciaEntrega,
      'REFERENCIA_LONGITUD',
      'La referencia de entrega supera los 300 caracteres'
    );
  }

  if (
    datos.montoDespacho === null ||
    datos.montoDespacho < 0
  ) {
    agregarError(
      'Monto Despacho',
      filaOriginal.montoDespacho,
      'MONTO_INVALIDO',
      'El monto debe ser un número mayor o igual a cero'
    );
  }

  if (datos.placa && datos.placa.length > 12) {
    agregarError(
      'Placa',
      filaOriginal.placa,
      'PLACA_LONGITUD',
      'La placa supera los 12 caracteres'
    );
  }

  if (datos.observaciones && datos.observaciones.length > 500) {
    agregarError(
      'Observaciones',
      filaOriginal.observaciones,
      'OBSERVACIONES_LONGITUD',
      'Las observaciones superan los 500 caracteres'
    );
  }

  return {
    datos,
    errores
  };
}

async function registrarErrores(
  connection,
  cargaId,
  numeroFila,
  filaOriginal,
  errores
) {
  const ordenVenta = convertirTexto(filaOriginal.ordenVenta) || null;
  const numeroGuia = convertirTexto(filaOriginal.numeroGuia) || null;
  const filaJson = JSON.stringify(filaOriginal);

  for (const error of errores) {
    await connection.execute(
      `INSERT INTO errores_importacion (
         error_fkcarga_id,
         error_numero_fila,
         error_orden_venta,
         error_numero_guia,
         error_campo_error,
         error_valor_recibido,
         error_codigo_error,
         error_mensaje_error,
         error_fila_original
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        cargaId,
        numeroFila,
        ordenVenta,
        numeroGuia,
        error.campo || null,
        error.valor || null,
        error.codigo,
        error.mensaje,
        filaJson
      ]
    );
  }
}

async function guardarFila(connection, cargaId, datos) {
  const ruc = datos.codigoCliente.substring(1);

  await connection.execute(
    `INSERT INTO clientes (
       cli_codigo,
       cli_ruc,
       cli_razon_social,
       cli_activo
     )
     VALUES (?, ?, ?, TRUE)
     ON DUPLICATE KEY UPDATE
       cli_razon_social = ?,
       cli_activo = TRUE`,
    [
      datos.codigoCliente,
      ruc,
      datos.razonSocial,
      datos.razonSocial
    ]
  );

  let vehiculoId = null;

  if (datos.placa) {
    await connection.execute(
      `INSERT INTO vehiculos (
         vhc_placa,
         vhc_activo
       )
       VALUES (?, TRUE)
       ON DUPLICATE KEY UPDATE
         vhc_activo = TRUE`,
      [datos.placa]
    );

    const [vehiculos] = await connection.execute(
      `SELECT vhc_id
       FROM vehiculos
       WHERE vhc_placa = ?
       LIMIT 1`,
      [datos.placa]
    );

    vehiculoId = vehiculos[0].vhc_id;
  }

  const [resultado] = await connection.execute(
    `INSERT INTO planificacion (
       plan_fkcarga_creacion_id,
       plan_fkultima_carga_id,
       plan_fecha_despacho,
       plan_orden_venta,
       plan_numero_guia,
       plan_fkcliente_id,
       plan_razon_social,
       plan_direccion_entrega,
       plan_referencia_entrega,
       plan_monto_despacho,
       plan_fkvhc_id,
       plan_estado_pedido,
       plan_estado_validacion,
       plan_observaciones
     )
     VALUES (
       ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
       'PLANIFICADO', 'VALIDADO', ?
     )
     ON DUPLICATE KEY UPDATE
       plan_id = LAST_INSERT_ID(plan_id),
       plan_fkultima_carga_id = ?,
       plan_fecha_despacho = ?,
       plan_fkcliente_id = ?,
       plan_razon_social = ?,
       plan_direccion_entrega = ?,
       plan_referencia_entrega = ?,
       plan_monto_despacho = ?,
       plan_fkvhc_id = COALESCE(?, plan_fkvhc_id),
       plan_estado_validacion = 'VALIDADO',
       plan_observaciones = ?`,
    [
      cargaId,
      cargaId,
      datos.fechaDespacho,
      datos.ordenVenta,
      datos.numeroGuia,
      datos.codigoCliente,
      datos.razonSocial,
      datos.direccionEntrega,
      datos.referenciaEntrega,
      datos.montoDespacho,
      vehiculoId,
      datos.observaciones,
      cargaId,
      datos.fechaDespacho,
      datos.codigoCliente,
      datos.razonSocial,
      datos.direccionEntrega,
      datos.referenciaEntrega,
      datos.montoDespacho,
      vehiculoId,
      datos.observaciones
    ]
  );

  return resultado.affectedRows === 1
    ? 'INSERTADA'
    : 'ACTUALIZADA';
}

async function procesarImportacion({
  buffer,
  nombreArchivo,
  usuarioId,
  tipoCarga = 'NUEVA'
}) {
  const tipoNormalizado = convertirTexto(tipoCarga).toUpperCase();

  if (!['NUEVA', 'REEMPLAZO'].includes(tipoNormalizado)) {
    const error = new Error('El tipo de carga debe ser NUEVA o REEMPLAZO');
    error.status = 400;
    throw error;
  }

  const analisis = await analizarExcel(buffer);

  if (!analisis) {
    const error = new Error(
      'No se encontró una hoja con la estructura de planificación'
    );
    error.status = 422;
    throw error;
  }

  if (analisis.faltantes.length > 0) {
    const error = new Error(
      `Faltan columnas obligatorias: ${analisis.faltantes.join(', ')}`
    );
    error.status = 422;
    throw error;
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.getWorksheet(analisis.hoja);
  const hash = crypto
    .createHash('sha256')
    .update(buffer)
    .digest('hex');

  const connection = await pool.getConnection();
  let cargaId = null;

  let totalFilas = 0;
  let filasInsertadas = 0;
  let filasActualizadas = 0;
  let filasConError = 0;
  let periodoDesde = null;
  let periodoHasta = null;

  try {
    const [carga] = await connection.execute(
      `INSERT INTO cargas_planificacion (
         cp_codigo,
         cp_usuario_carga_id,
         cp_tipo_carga,
         cp_estado,
         cp_archivo_nombre,
         cp_archivo_hash_sha256
       )
       VALUES (?, ?, ?, 'PROCESANDO', ?, ?)`,
      [
        generarCodigoCarga(),
        usuarioId,
        tipoNormalizado,
        nombreArchivo,
        hash
      ]
    );

    cargaId = carga.insertId;

    for (
      let numeroFila = analisis.filaEncabezados + 1;
      numeroFila <= worksheet.actualRowCount;
      numeroFila += 1
    ) {
      const fila = worksheet.getRow(numeroFila);
      const filaOriginal = extraerFila(fila, analisis.columnas);

      if (filaEstaVacia(filaOriginal)) {
        continue;
      }

      totalFilas += 1;

      const { datos, errores } = validarFila(filaOriginal);

      if (errores.length > 0) {
        await registrarErrores(
          connection,
          cargaId,
          numeroFila,
          filaOriginal,
          errores
        );

        filasConError += 1;
        continue;
      }

      try {
        await connection.beginTransaction();

        const resultado = await guardarFila(
          connection,
          cargaId,
          datos
        );

        await connection.commit();

        if (resultado === 'INSERTADA') {
          filasInsertadas += 1;
        } else {
          filasActualizadas += 1;
        }

        if (!periodoDesde || datos.fechaDespacho < periodoDesde) {
          periodoDesde = datos.fechaDespacho;
        }

        if (!periodoHasta || datos.fechaDespacho > periodoHasta) {
          periodoHasta = datos.fechaDespacho;
        }
      } catch (errorFila) {
        await connection.rollback();

        await registrarErrores(
          connection,
          cargaId,
          numeroFila,
          filaOriginal,
          [
            {
              campo: null,
              valor: null,
              codigo: 'ERROR_BASE_DATOS',
              mensaje: errorFila.message.substring(0, 500)
            }
          ]
        );

        filasConError += 1;
      }
    }

    const estadoFinal = filasConError > 0
      ? 'PROCESADA_CON_ERRORES'
      : 'PROCESADA';

    const mensajeResultado =
      `Procesadas: ${totalFilas}. ` +
      `Insertadas: ${filasInsertadas}. ` +
      `Actualizadas: ${filasActualizadas}. ` +
      `Con error: ${filasConError}.`;

    await connection.execute(
      `UPDATE cargas_planificacion
       SET
         cp_periodo_desde = ?,
         cp_periodo_hasta = ?,
         cp_estado = ?,
         cp_total_filas = ?,
         cp_filas_insertadas = ?,
         cp_filas_actualizadas = ?,
         cp_filas_con_error = ?,
         cp_mensaje_resultado = ?,
         cp_finalizado_en = CURRENT_TIMESTAMP(3)
       WHERE cp_id = ?`,
      [
        periodoDesde,
        periodoHasta,
        estadoFinal,
        totalFilas,
        filasInsertadas,
        filasActualizadas,
        filasConError,
        mensajeResultado,
        cargaId
      ]
    );

    await connection.execute(
      `INSERT INTO auditoria (
         aud_fkuser_id,
         aud_entidad,
         aud_entidad_id,
         aud_accion,
         aud_datos_nuevos
       )
       VALUES (?, 'cargas_planificacion', ?, 'IMPORTAR', ?)`,
      [
        usuarioId,
        String(cargaId),
        JSON.stringify({
          totalFilas,
          filasInsertadas,
          filasActualizadas,
          filasConError,
          estado: estadoFinal
        })
      ]
    );

    return {
      cargaId,
      estado: estadoFinal,
      totalFilas,
      filasInsertadas,
      filasActualizadas,
      filasConError,
      periodoDesde,
      periodoHasta
    };
  } catch (error) {
    if (cargaId) {
      await connection.execute(
        `UPDATE cargas_planificacion
         SET
           cp_estado = 'FALLIDA',
           cp_mensaje_resultado = ?,
           cp_finalizado_en = CURRENT_TIMESTAMP(3)
         WHERE cp_id = ?`,
        [error.message.substring(0, 1000), cargaId]
      );
    }

    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  procesarImportacion
};

