require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const { pool, probarConexion } = require('./config/database');
const authRoutes = require('./routes/auth.routes');
const usuariosRoutes = require('./routes/usuarios.routes');
const planificacionRoutes =
  require('./routes/planificacion.routes');
const rutasRoutes = require('./routes/rutas.routes');
const conductorRoutes = require('./routes/conductor.routes');
const evidenciasRoutes =
  require('./routes/evidencias.routes');
const catalogosRoutes = require('./routes/catalogos.routes');
const indicadoresRoutes = require('./routes/indicadores.routes');
const auditoriaRoutes = require('./routes/auditoria.routes');

const app = express();
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';

app.use(helmet());
app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/planificacion', planificacionRoutes);
app.use('/api/rutas', rutasRoutes);
app.use('/api/conductor', conductorRoutes);
app.use('/api/evidencias', evidenciasRoutes);
app.use('/api/catalogos', catalogosRoutes);
app.use('/api/indicadores', indicadoresRoutes);
app.use('/api/auditoria', auditoriaRoutes);

app.get('/api/health', async (req, res) => {
  try {
    const [resultado] = await pool.query(`
      SELECT
        DATABASE() AS base_datos,
        CURRENT_TIMESTAMP AS fecha_servidor
    `);

    res.status(200).json({
      ok: true,
      mensaje: 'API de seguimiento de pedidos operativa',
      baseDatos: resultado[0].base_datos,
      fechaServidor: resultado[0].fecha_servidor
    });
  } catch (error) {
    console.error('Error verificando la API:', error.message);

    res.status(500).json({
      ok: false,
      mensaje: 'No se pudo conectar con la base de datos'
    });
  }
});

async function iniciarServidor() {
  try {
    if (!process.env.JWT_SECRET) {
      throw new Error('Falta JWT_SECRET en el archivo .env');
    }

    await probarConexion();

    app.listen(port, host, () => {
      console.log(`API disponible en http://${host}:${port}`);
    });
  } catch (error) {
    console.error('No fue posible iniciar la API');
    console.error(error.message);
    process.exit(1);
  }
}

iniciarServidor();
