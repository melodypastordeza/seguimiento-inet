const ExcelJS = require('exceljs');

const encabezados = {
  fechaDespacho: [
    'fecha de despacho',
    'fecha despacho',
    'fecha'
  ],
  placa: [
    'placa'
  ],
  ordenVenta: [
    'ov',
    'orden de venta',
    'orden venta'
  ],
  numeroGuia: [
    'numero guia',
    'número guía',
    'guia',
    'guía'
  ],
  codigoCliente: [
    'codigo cliente',
    'código cliente',
    'cod cliente'
  ],
  razonSocial: [
    'razon social',
    'razón social'
  ],
  direccionEntrega: [
    'direccion entrega',
    'dirección entrega',
    'direccion de entrega'
  ],
  referenciaEntrega: [
    'referencia entrega',
    'referencia'
  ],
  montoDespacho: [
    'monto despacho',
    'monto de despacho',
    'monto planificado'
  ],
  observaciones: [
    'observaciones',
    'comentario'
  ]
};

const obligatorios = [
  'fechaDespacho',
  'ordenVenta',
  'numeroGuia',
  'codigoCliente',
  'razonSocial',
  'direccionEntrega',
  'montoDespacho'
];

function normalizarTexto(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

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

  return valor;
}

function encontrarCampo(nombreEncabezado) {
  const nombreNormalizado = normalizarTexto(nombreEncabezado);

  for (const [campo, variantes] of Object.entries(encabezados)) {
    const coincide = variantes.some(
      (variante) => normalizarTexto(variante) === nombreNormalizado
    );

    if (coincide) {
      return campo;
    }
  }

  return null;
}

function buscarFilaEncabezados(worksheet) {
  const limite = Math.min(worksheet.actualRowCount, 10);

  for (let numeroFila = 1; numeroFila <= limite; numeroFila += 1) {
    const fila = worksheet.getRow(numeroFila);
    const columnas = {};

    fila.eachCell({ includeEmpty: false }, (celda, numeroColumna) => {
      const campo = encontrarCampo(obtenerValorCelda(celda));

      if (campo && !columnas[campo]) {
        columnas[campo] = numeroColumna;
      }
    });

    const camposPrincipales = [
      'fechaDespacho',
      'ordenVenta',
      'numeroGuia',
      'razonSocial',
      'montoDespacho'
    ];

    const coincidencias = camposPrincipales.filter(
      (campo) => columnas[campo]
    ).length;

    if (coincidencias >= 4) {
      return {
        numeroFila,
        columnas
      };
    }
  }

  return null;
}

function contarFilasConDatos(worksheet, filaEncabezados, columnas) {
  let total = 0;

  for (
    let numeroFila = filaEncabezados + 1;
    numeroFila <= worksheet.actualRowCount;
    numeroFila += 1
  ) {
    const fila = worksheet.getRow(numeroFila);

    const tieneDatos = [
      columnas.fechaDespacho,
      columnas.ordenVenta,
      columnas.numeroGuia
    ]
      .filter(Boolean)
      .some((numeroColumna) => {
        const valor = obtenerValorCelda(fila.getCell(numeroColumna));
        return valor !== null &&
          valor !== undefined &&
          String(valor).trim() !== '';
      });

    if (tieneDatos) {
      total += 1;
    }
  }

  return total;
}

async function analizarExcel(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const hojasOrdenadas = [...workbook.worksheets].sort((a, b) => {
    const aEsInformacion =
      normalizarTexto(a.name) === 'informacion' ? 0 : 1;

    const bEsInformacion =
      normalizarTexto(b.name) === 'informacion' ? 0 : 1;

    return aEsInformacion - bEsInformacion;
  });

  for (const worksheet of hojasOrdenadas) {
    const resultado = buscarFilaEncabezados(worksheet);

    if (!resultado) {
      continue;
    }

    const faltantes = obligatorios.filter(
      (campo) => !resultado.columnas[campo]
    );

    return {
      hoja: worksheet.name,
      filaEncabezados: resultado.numeroFila,
      columnas: resultado.columnas,
      faltantes,
      totalFilas: contarFilasConDatos(
        worksheet,
        resultado.numeroFila,
        resultado.columnas
      )
    };
  }

  return null;
}

module.exports = {
  analizarExcel
};