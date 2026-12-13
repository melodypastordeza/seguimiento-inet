import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../services/api';

export function ImportPlanningPage() {
  const inputRef = useRef(null);
  const [archivo, setArchivo] = useState(null);
  const [tipoCarga, setTipoCarga] = useState('NUEVA');
  const [validacion, setValidacion] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState('');
  const [accion, setAccion] = useState('');
  const cargando = Boolean(accion);

  function seleccionarArchivo(evento) {
    setArchivo(evento.target.files?.[0] || null);
    setValidacion(null);
    setResultado(null);
    setError('');
  }

  function limpiar() {
    setArchivo(null);
    setValidacion(null);
    setResultado(null);
    setError('');
    if (inputRef.current) inputRef.current.value = '';
  }

  async function validar() {
    if (!archivo) return setError('Selecciona un archivo Excel.');
    setAccion('validar');
    setError('');
    setResultado(null);
    try {
      const formulario = new FormData();
      formulario.append('archivo', archivo);
      setValidacion(await apiFetch('/planificacion/validar', {
        method: 'POST', body: formulario
      }));
    } catch (err) {
      setValidacion(null);
      const faltantes = err.datos?.columnasFaltantes;
      setError(faltantes?.length
        ? `${err.message}: ${faltantes.join(', ')}`
        : err.message);
    } finally {
      setAccion('');
    }
  }

  async function importar() {
    if (!archivo || !validacion?.ok) {
      return setError('Primero debes validar correctamente el archivo.');
    }
    setAccion('importar');
    setError('');
    try {
      const formulario = new FormData();
      formulario.append('archivo', archivo);
      formulario.append('tipoCarga', tipoCarga);
      setResultado(await apiFetch('/planificacion/importar', {
        method: 'POST', body: formulario
      }));
      setValidacion(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setAccion('');
    }
  }

  return (
    <div className="workspace-page">
      <header className="workspace-header">
        <Link to="/inicio" className="back-link">← Volver al inicio</Link>
        <p className="eyebrow">Planificación</p>
        <h1>Importar planificación</h1>
        <p>Valida el archivo antes de incorporarlo a la base de datos.</p>
      </header>

      <main className="workspace-content">
        <section className="upload-card">
          <div className="step-heading">
            <span>01</span>
            <div><h2>Seleccionar archivo</h2><p>Se admiten archivos .xlsx.</p></div>
          </div>

          <label className="file-drop" htmlFor="archivo-planificacion">
            <input ref={inputRef} id="archivo-planificacion" type="file"
              accept=".xlsx" onChange={seleccionarArchivo} disabled={cargando} />
            <span className="file-icon">XLSX</span>
            <strong>{archivo?.name || 'Selecciona el archivo de planificación'}</strong>
            <small>{archivo
              ? `${(archivo.size / 1024).toFixed(1)} KB`
              : 'Tamaño máximo: 10 MB'}</small>
          </label>

          <label className="select-field">
            <span>Tipo de carga</span>
            <select value={tipoCarga} disabled={cargando}
              onChange={(e) => setTipoCarga(e.target.value)}>
              <option value="NUEVA">Nueva planificación</option>
              <option value="REEMPLAZO">Reemplazo</option>
            </select>
          </label>

          {error && <div className="form-error" role="alert">{error}</div>}
          {validacion?.ok && (
            <div className="success-panel">
              <strong>El archivo tiene una estructura válida</strong>
              <span>Hoja: {validacion.hoja} · Filas: {validacion.totalFilasDetectadas}</span>
            </div>
          )}

          <div className="action-bar">
            <button className="secondary-button" onClick={limpiar}
              disabled={cargando || !archivo}>Limpiar</button>
            <button className="secondary-button accent" onClick={validar}
              disabled={cargando || !archivo}>
              {accion === 'validar' ? 'Validando…' : 'Validar archivo'}
            </button>
            <button className="primary-button compact-button" onClick={importar}
              disabled={cargando || !validacion?.ok}>
              {accion === 'importar' ? 'Importando…' : 'Importar planificación'}
            </button>
          </div>
        </section>

        <aside className="requirements-card">
          <p className="eyebrow">Estructura requerida</p>
          <h2>Columnas obligatorias</h2>
          <ul>
            <li>Fecha de despacho</li><li>OV</li><li>Número Guía</li>
            <li>Código Cliente</li><li>Razón Social</li>
            <li>Dirección Entrega</li><li>Monto Despacho</li>
          </ul>
          <p>Placa, referencia y observaciones son opcionales.</p>
        </aside>

        {resultado?.resultado && (
          <section className="result-card">
            <div className="result-heading">
              <div><p className="eyebrow">Carga finalizada</p><h2>{resultado.mensaje}</h2></div>
              <span className={`status-chip ${resultado.resultado.filasConError > 0 ? 'warning' : 'success'}`}>
                {resultado.resultado.estado}
              </span>
            </div>
            <div className="metric-grid">
              <article><span>Total</span><strong>{resultado.resultado.totalFilas}</strong></article>
              <article><span>Insertadas</span><strong>{resultado.resultado.filasInsertadas}</strong></article>
              <article><span>Actualizadas</span><strong>{resultado.resultado.filasActualizadas}</strong></article>
              <article><span>Con error</span><strong>{resultado.resultado.filasConError}</strong></article>
            </div>
            <p className="result-reference">Carga: {resultado.resultado.cargaId}</p>
          </section>
        )}
      </main>
    </div>
  );
}

