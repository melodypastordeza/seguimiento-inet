import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiFetch } from '../services/api';

function fechaLegible(valor) {
  if (!valor) return '—';
  const partes = String(valor).substring(0, 10).split('-');
  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : valor;
}

function leerSeleccion(locationState) {
  if (Array.isArray(locationState?.pedidos) && locationState.pedidos.length > 0) {
    sessionStorage.setItem(
      'inet_pedidos_ruta',
      JSON.stringify(locationState.pedidos)
    );
    return locationState.pedidos;
  }

  try {
    return JSON.parse(sessionStorage.getItem('inet_pedidos_ruta')) || [];
  } catch {
    return [];
  }
}

export function RouteAssignmentPage() {
  const location = useLocation();
  const [pedidos, setPedidos] = useState(() => leerSeleccion(location.state));
  const [conductores, setConductores] = useState([]);
  const [vehiculos, setVehiculos] = useState([]);
  const [conductorId, setConductorId] = useState('');
  const [vehiculoId, setVehiculoId] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [cargandoCatalogos, setCargandoCatalogos] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState(null);

  const fechaRuta = useMemo(
    () => String(pedidos[0]?.plan_fecha_despacho || '').substring(0, 10),
    [pedidos]
  );

  useEffect(() => {
    let activa = true;

    async function cargarCatalogos() {
      try {
        const respuesta = await apiFetch('/catalogos/asignacion-ruta');
        if (activa) {
          setConductores(respuesta.conductores || []);
          setVehiculos(respuesta.vehiculos || []);
        }
      } catch (err) {
        if (activa) setError(err.message);
      } finally {
        if (activa) setCargandoCatalogos(false);
      }
    }

    if (pedidos.length > 0) cargarCatalogos();

    return () => { activa = false; };
  }, [pedidos.length]);

  function moverPedido(indice, desplazamiento) {
    const destino = indice + desplazamiento;
    if (destino < 0 || destino >= pedidos.length) return;

    setPedidos((actuales) => {
      const copia = [...actuales];
      [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
      sessionStorage.setItem('inet_pedidos_ruta', JSON.stringify(copia));
      return copia;
    });
  }

  function actualizarHora(planId, hora) {
    setPedidos((actuales) => {
      const nuevos = actuales.map((pedido) => (
        pedido.plan_id === planId ? { ...pedido, horaEstimada: hora } : pedido
      ));
      sessionStorage.setItem('inet_pedidos_ruta', JSON.stringify(nuevos));
      return nuevos;
    });
  }

  function quitarPedido(planId) {
    setPedidos((actuales) => {
      const nuevos = actuales.filter((pedido) => pedido.plan_id !== planId);
      sessionStorage.setItem('inet_pedidos_ruta', JSON.stringify(nuevos));
      return nuevos;
    });
  }

  async function crearRuta(evento) {
    evento.preventDefault();
    setError('');
    setResultado(null);

    if (!conductorId || !vehiculoId) {
      return setError('Selecciona un conductor y un vehículo.');
    }

    if (pedidos.length === 0) {
      return setError('Debes incluir al menos un pedido.');
    }

    setGuardando(true);

    try {
      const respuesta = await apiFetch('/rutas', {
        method: 'POST',
        body: JSON.stringify({
          fechaRuta,
          conductorId: Number(conductorId),
          vehiculoId: Number(vehiculoId),
          observaciones: observaciones.trim() || null,
          pedidos: pedidos.map((pedido, indice) => ({
            planId: pedido.plan_id,
            secuencia: indice + 1,
            horaEstimada: pedido.horaEstimada || null
          }))
        })
      });

      setResultado(respuesta.ruta);
      sessionStorage.removeItem('inet_pedidos_ruta');
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  if (pedidos.length === 0 && !resultado) {
    return (
      <div className="route-page">
        <header className="route-header">
          <div><Link to="/planificacion" className="back-link">← Volver a planificación</Link>
            <p className="eyebrow">Asignación operativa</p><h1>Nueva ruta</h1></div>
        </header>
        <main className="route-content">
          <section className="route-empty">
            <span>!</span>
            <h2>No hay pedidos seleccionados</h2>
            <p>Regresa a planificación y selecciona pedidos planificados de una misma fecha.</p>
            <Link className="header-action" to="/planificacion">Seleccionar pedidos</Link>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="route-page">
      <header className="route-header">
        <div>
          <Link to="/planificacion" className="back-link">← Volver a planificación</Link>
          <p className="eyebrow">Asignación operativa</p>
          <h1>Nueva ruta</h1>
          <p>Asigna el conductor, vehículo y secuencia de entregas.</p>
        </div>
        {!resultado && <div className="route-date"><span>Fecha de ruta</span><strong>{fechaLegible(fechaRuta)}</strong></div>}
      </header>

      <main className="route-content">
        {resultado ? (
          <section className="route-success">
            <span className="success-symbol">✓</span>
            <p className="eyebrow">Asignación terminada</p>
            <h2>Ruta creada correctamente</h2>
            <p>Los pedidos fueron asignados y ya estarán disponibles para el conductor.</p>
            <div className="route-code"><span>Código generado</span><strong>{resultado.codigo}</strong></div>
            <div className="success-actions">
              <Link className="secondary-button route-link" to="/inicio">Ir al inicio</Link>
              <Link className="header-action" to="/planificacion">Volver a planificación</Link>
            </div>
          </section>
        ) : (
          <form className="route-layout" onSubmit={crearRuta}>
            <section className="route-form-card">
              <div className="route-section-title"><span>01</span><div><h2>Recursos de la ruta</h2><p>Selecciona los recursos disponibles.</p></div></div>
              <div className="route-fields">
                <label><span>Conductor *</span>
                  <select value={conductorId} onChange={(e) => setConductorId(e.target.value)} disabled={cargandoCatalogos || guardando}>
                    <option value="">Seleccionar conductor</option>
                    {conductores.map((conductor) => <option value={conductor.id} key={conductor.id}>{conductor.nombre} {conductor.apellido}</option>)}
                  </select>
                </label>
                <label><span>Vehículo *</span>
                  <select value={vehiculoId} onChange={(e) => setVehiculoId(e.target.value)} disabled={cargandoCatalogos || guardando}>
                    <option value="">Seleccionar vehículo</option>
                    {vehiculos.map((vehiculo) => <option value={vehiculo.id} key={vehiculo.id}>{vehiculo.placa}{vehiculo.marca ? ` · ${vehiculo.marca}` : ''}</option>)}
                  </select>
                </label>
              </div>
              {!cargandoCatalogos && conductores.length === 0 && <p className="catalog-warning">No existen conductores activos disponibles.</p>}
              {!cargandoCatalogos && vehiculos.length === 0 && <p className="catalog-warning">No existen vehículos activos disponibles.</p>}
              <label className="notes-field"><span>Observaciones</span><textarea maxLength="500" rows="3" value={observaciones} onChange={(e) => setObservaciones(e.target.value)} placeholder="Información adicional para la ruta (opcional)" disabled={guardando} /></label>
            </section>

            <section className="route-orders-card">
              <div className="route-section-title"><span>02</span><div><h2>Secuencia de entregas</h2><p>Usa las flechas para ordenar los pedidos.</p></div><strong className="order-count">{pedidos.length}</strong></div>
              <div className="route-orders">
                {pedidos.map((pedido, indice) => (
                  <article className="route-order" key={pedido.plan_id}>
                    <span className="sequence-number">{indice + 1}</span>
                    <div className="route-order-info"><strong>{pedido.plan_numero_guia}</strong><span>{pedido.plan_razon_social}</span><small>{pedido.plan_direccion_entrega}</small></div>
                    <label className="time-field"><span>Hora estimada</span><input type="time" value={pedido.horaEstimada || ''} onChange={(e) => actualizarHora(pedido.plan_id, e.target.value)} disabled={guardando} /></label>
                    <div className="order-controls">
                      <button type="button" title="Subir" disabled={indice === 0 || guardando} onClick={() => moverPedido(indice, -1)}>↑</button>
                      <button type="button" title="Bajar" disabled={indice === pedidos.length - 1 || guardando} onClick={() => moverPedido(indice, 1)}>↓</button>
                      <button type="button" className="remove-order" title="Quitar" disabled={guardando} onClick={() => quitarPedido(pedido.plan_id)}>×</button>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {error && <div className="form-error route-error" role="alert">{error}</div>}
            <footer className="route-actions">
              <Link className="secondary-button route-link" to="/planificacion">Cancelar</Link>
              <button className="primary-button create-route-button" type="submit" disabled={guardando || cargandoCatalogos || conductores.length === 0 || vehiculos.length === 0}>{guardando ? 'Creando ruta…' : 'Crear y asignar ruta'}</button>
            </footer>
          </form>
        )}
      </main>
    </div>
  );
}
