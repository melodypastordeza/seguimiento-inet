const fs = require('fs/promises');
const path = require('path');
const ExcelJS = require('exceljs');

async function crearPlantilla() {
  const workbook = new ExcelJS.Workbook();

  workbook.creator = 'INET S.A.C.';
  workbook.created = new Date();

  const planificacion = workbook.addWorksheet('Planificacion', {
    views: [
      {
        state: 'frozen',
        ySplit: 1
      }
    ]
  });

  planificacion.columns = [
    {
      header: 'Fecha de despacho',
      key: 'fechaDespacho',
      width: 18
    },
    {
      header: 'Placa',
      key: 'placa',
      width: 14
    },
    {
      header: 'OV',
      key: 'ordenVenta',
      width: 15
    },
    {
      header: 'Número Guía',
      key: 'numeroGuia',
      width: 18
    },
    {
      header: 'Código Cliente',
      key: 'codigoCliente',
      width: 19
    },
    {
      header: 'Razón Social',
      key: 'razonSocial',
      width: 38
    },
    {
      header: 'Dirección Entrega',
      key: 'direccionEntrega',
      width: 38
    },
    {
      header: 'Referencia Entrega',
      key: 'referenciaEntrega',
      width: 25
    },
    {
      header: 'Monto Despacho',
      key: 'montoDespacho',
      width: 18
    },
    {
      header: 'Observaciones',
      key: 'observaciones',
      width: 40
    }
  ];

  planificacion.addRows([
    {
      fechaDespacho: new Date(2026, 11, 15),
      placa: 'BSG880',
      ordenVenta: '2605001',
      numeroGuia: 'T001-30001',
      codigoCliente: 'C20123456789',
      razonSocial: 'CLIENTE DE PRUEBA UNO S.A.C.',
      direccionEntrega: 'Av. Industrial 123, Lima',
      referenciaEntrega: 'Puerta principal',
      montoDespacho: 1500.50,
      observaciones: 'Fila de prueba'
    },
    {
      fechaDespacho: new Date(2026, 11, 15),
      placa: 'BXJ905',
      ordenVenta: '2605002',
      numeroGuia: 'T001-30002',
      codigoCliente: 'C20987654321',
      razonSocial: 'CLIENTE DE PRUEBA DOS S.A.C.',
      direccionEntrega: 'Calle Los Talleres 456, Callao',
      referenciaEntrega: 'Almacén 2',
      montoDespacho: 850.75,
      observaciones: ''
    },
    {
      fechaDespacho: new Date(2026, 11, 16),
      placa: '',
      ordenVenta: '2605003',
      numeroGuia: 'T001-30003',
      codigoCliente: 'C20456789123',
      razonSocial: 'CLIENTE DE PRUEBA TRES S.A.C.',
      direccionEntrega: 'Jr. Comercio 789, Lima',
      referenciaEntrega: '',
      montoDespacho: 2300,
      observaciones: 'La placa puede asignarse después'
    }
  ]);

  const encabezado = planificacion.getRow(1);

  encabezado.font = {
    name: 'Arial',
    size: 10,
    bold: true,
    color: {
      argb: 'FFFFFFFF'
    }
  };

  encabezado.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: {
      argb: 'FF1F4E78'
    }
  };

  encabezado.alignment = {
    horizontal: 'center',
    vertical: 'middle',
    wrapText: true
  };

  planificacion.getColumn('fechaDespacho').numFmt = 'dd/mm/yyyy';
  planificacion.getColumn('montoDespacho').numFmt = '#,##0.00';

  planificacion.autoFilter = {
    from: 'A1',
    to: 'J1'
  };

  planificacion.eachRow((fila, numeroFila) => {
    if (numeroFila > 1) {
      fila.font = {
        name: 'Arial',
        size: 10
      };

      fila.alignment = {
        vertical: 'middle'
      };
    }
  });

  const instrucciones = workbook.addWorksheet('Instrucciones');

  instrucciones.columns = [
    {
      header: 'Campo',
      key: 'campo',
      width: 25
    },
    {
      header: 'Indicaciones',
      key: 'indicaciones',
      width: 70
    }
  ];

  instrucciones.addRows([
    {
      campo: 'Fecha de despacho',
      indicaciones: 'Obligatoria. Usar una fecha válida de Excel.'
    },
    {
      campo: 'Placa',
      indicaciones: 'Opcional. Se normalizará en mayúsculas.'
    },
    {
      campo: 'OV',
      indicaciones: 'Obligatoria. Número de orden de venta.'
    },
    {
      campo: 'Número Guía',
      indicaciones: 'Obligatoria. Se combina con la OV.'
    },
    {
      campo: 'Código Cliente',
      indicaciones: 'Obligatorio. C seguido de los 11 dígitos del RUC.'
    },
    {
      campo: 'Razón Social',
      indicaciones: 'Obligatoria.'
    },
    {
      campo: 'Dirección Entrega',
      indicaciones: 'Obligatoria.'
    },
    {
      campo: 'Referencia Entrega',
      indicaciones: 'Opcional.'
    },
    {
      campo: 'Monto Despacho',
      indicaciones: 'Obligatorio. Número mayor o igual a cero.'
    },
    {
      campo: 'Observaciones',
      indicaciones: 'Opcional.'
    }
  ]);

  instrucciones.getRow(1).font = {
    name: 'Arial',
    size: 10,
    bold: true,
    color: {
      argb: 'FFFFFFFF'
    }
  };

  instrucciones.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: {
      argb: 'FF1F4E78'
    }
  };

  const carpeta = path.join(__dirname, '..', 'plantillas');
  const archivo = path.join(
    carpeta,
    'Plantilla_planificacion_INET.xlsx'
  );

  await fs.mkdir(carpeta, {
    recursive: true
  });

  await workbook.xlsx.writeFile(archivo);

  console.log('Plantilla creada correctamente');
  console.log(archivo);
}

crearPlantilla().catch((error) => {
  console.error('No fue posible crear la plantilla');
  console.error(error.message);
  process.exitCode = 1;
});