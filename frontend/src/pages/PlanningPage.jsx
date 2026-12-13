import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../services/api';

const ESTADOS = ['PLANIFICADO','ASIGNADO','EN_RUTA','ENTREGADO','RECHAZADO','REPROGRAMADO','CANCELADO','REEMPLAZADO'];
const ETIQUETAS_ESTADO = {PLANIFICADO:'Planificado',ASIGNADO:'Asignado',EN_RUTA:'En ruta',ENTREGADO:'Entregado',RECHAZADO:'Rechazado',REPROGRAMADO:'Reprogramado',CANCELADO:'Cancelado',REEMPLAZADO:'Reemplazado'};
const FILTROS_INICIALES = {fechaDesde:'',fechaHasta:'',estado:'',busqueda:''};

function fechaISO(valor){return valor?String(valor).substring(0,10):''}
function fechaLegible(valor){if(!valor)return'—';const fecha=fechaISO(valor).split('-');return fecha.length===3?`${fecha[2]}/${fecha[1]}/${fecha[0]}`:valor}
function moneda(valor){return new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(Number(valor||0))}

export function PlanningPage(){
  const navigate=useNavigate();
  const [formulario,setFormulario]=useState(FILTROS_INICIALES);
  const [filtros,setFiltros]=useState(FILTROS_INICIALES);
  const [pedidos,setPedidos]=useState([]);
  const [seleccionados,setSeleccionados]=useState([]);
  const [paginacion,setPaginacion]=useState({pagina:1,limite:20,total:0,totalPaginas:0});
  const [pagina,setPagina]=useState(1);
  const [cargando,setCargando]=useState(true);
  const [error,setError]=useState('');

  useEffect(()=>{let activa=true;async function cargarPedidos(){setCargando(true);setError('');const parametros=new URLSearchParams({pagina:String(pagina),limite:'20'});Object.entries(filtros).forEach(([clave,valor])=>{if(valor)parametros.set(clave,valor)});try{const respuesta=await apiFetch(`/planificacion/pedidos?${parametros.toString()}`);if(activa){setPedidos(respuesta.pedidos||[]);setPaginacion(respuesta.paginacion);setSeleccionados([])}}catch(err){if(activa){setPedidos([]);setError(err.message)}}finally{if(activa)setCargando(false)}}cargarPedidos();return()=>{activa=false}},[filtros,pagina]);

  const resumen=useMemo(()=>({visibles:pedidos.length,planificados:pedidos.filter(p=>p.plan_estado_pedido==='PLANIFICADO').length,asignados:pedidos.filter(p=>['ASIGNADO','EN_RUTA'].includes(p.plan_estado_pedido)).length}),[pedidos]);
  const pedidosSeleccionados=useMemo(()=>pedidos.filter(p=>seleccionados.includes(p.plan_id)),[pedidos,seleccionados]);
  const fechaSeleccionada=fechaISO(pedidosSeleccionados[0]?.plan_fecha_despacho);

  function actualizarFiltro(e){const{name,value}=e.target;setFormulario(actual=>({...actual,[name]:value}))}
  function aplicarFiltros(e){e.preventDefault();setPagina(1);setFiltros({...formulario,busqueda:formulario.busqueda.trim()})}
  function limpiarFiltros(){setFormulario(FILTROS_INICIALES);setFiltros(FILTROS_INICIALES);setPagina(1)}
  function puedeSeleccionarse(pedido){return pedido.plan_estado_pedido==='PLANIFICADO'&&(!fechaSeleccionada||fechaISO(pedido.plan_fecha_despacho)===fechaSeleccionada)}
  function alternarPedido(pedido){setError('');if(pedido.plan_estado_pedido!=='PLANIFICADO')return;const fecha=fechaISO(pedido.plan_fecha_despacho);if(fechaSeleccionada&&fecha!==fechaSeleccionada&&!seleccionados.includes(pedido.plan_id)){setError('Para crear una ruta, todos los pedidos seleccionados deben tener la misma fecha de despacho.');return}setSeleccionados(actual=>actual.includes(pedido.plan_id)?actual.filter(id=>id!==pedido.plan_id):[...actual,pedido.plan_id])}
  function seleccionarPlanificados(){const disponibles=pedidos.filter(p=>p.plan_estado_pedido==='PLANIFICADO');if(disponibles.length===0)return;const fecha=fechaISO(disponibles[0].plan_fecha_despacho);setSeleccionados(disponibles.filter(p=>fechaISO(p.plan_fecha_despacho)===fecha).map(p=>p.plan_id))}
  function continuarAsignacion(){if(pedidosSeleccionados.length===0){setError('Selecciona al menos un pedido planificado.');return}navigate('/rutas/nueva',{state:{pedidos:pedidosSeleccionados}})}

  return <div className="planning-page">
    <header className="planning-header"><div><Link to="/inicio" className="back-link">← Volver al inicio</Link><p className="eyebrow">Operación de despachos</p><h1>Planificación</h1><p>Consulta los pedidos importados y prepara su asignación.</p></div><Link to="/planificacion/importar" className="header-action">Importar archivo</Link></header>
    <main className="planning-content">
      <section className="planning-summary" aria-label="Resumen de resultados"><article><span>Total encontrado</span><strong>{paginacion.total}</strong></article><article><span>Mostrados en esta página</span><strong>{resumen.visibles}</strong></article><article><span>Planificados en esta página</span><strong>{resumen.planificados}</strong></article><article><span>Asignados o en ruta</span><strong>{resumen.asignados}</strong></article></section>
      <section className="filter-card"><div className="filter-title"><div><p className="eyebrow">Filtros</p><h2>Buscar pedidos</h2></div><button type="button" className="text-button" onClick={limpiarFiltros}>Limpiar filtros</button></div><form className="filter-grid" onSubmit={aplicarFiltros}><label><span>Fecha desde</span><input type="date" name="fechaDesde" value={formulario.fechaDesde} onChange={actualizarFiltro}/></label><label><span>Fecha hasta</span><input type="date" name="fechaHasta" value={formulario.fechaHasta} onChange={actualizarFiltro}/></label><label><span>Estado</span><select name="estado" value={formulario.estado} onChange={actualizarFiltro}><option value="">Todos los estados</option>{ESTADOS.map(estado=><option value={estado} key={estado}>{ETIQUETAS_ESTADO[estado]}</option>)}</select></label><label className="search-field"><span>Guía, OV, código o cliente</span><input type="search" name="busqueda" value={formulario.busqueda} placeholder="Ej.: T001-30001" onChange={actualizarFiltro}/></label><button className="primary-button filter-button" type="submit">Buscar</button></form></section>
      {seleccionados.length>0&&<section className="selection-bar"><div><strong>{seleccionados.length} pedido{seleccionados.length===1?'':'s'} seleccionado{seleccionados.length===1?'':'s'}</strong><span>Fecha de ruta: {fechaLegible(fechaSeleccionada)}</span></div><button type="button" className="text-button" onClick={()=>setSeleccionados([])}>Cancelar selección</button><button type="button" className="primary-button selection-button" onClick={continuarAsignacion}>Asignar conductor y vehículo →</button></section>}
      <section className="planning-table-card"><div className="table-heading"><div><p className="eyebrow">Resultados</p><h2>Pedidos registrados</h2></div><div className="table-heading-actions"><button type="button" className="text-button" onClick={seleccionarPlanificados} disabled={resumen.planificados===0}>Seleccionar planificados</button><span>{paginacion.total} registro{paginacion.total===1?'':'s'}</span></div></div>{error&&<div className="form-error" role="alert">{error}</div>}<div className="selection-help">Solo se pueden seleccionar pedidos <strong>planificados</strong> de una misma fecha.</div>
        <div className="table-scroll"><table className="planning-table selectable-table"><thead><tr><th className="check-column"><span className="sr-only">Seleccionar</span></th><th>Fecha</th><th>Guía / OV</th><th>Cliente</th><th>Entrega</th><th>Asignación</th><th>Monto</th><th>Estado</th></tr></thead><tbody>{cargando?<tr><td colSpan="8" className="empty-row">Cargando planificación…</td></tr>:pedidos.length===0?<tr><td colSpan="8" className="empty-row">No se encontraron pedidos con los filtros seleccionados.</td></tr>:pedidos.map(pedido=>{const marcado=seleccionados.includes(pedido.plan_id);const habilitado=puedeSeleccionarse(pedido)||marcado;return <tr key={pedido.plan_id} className={marcado?'selected-row':''}><td className="check-column"><input className="order-checkbox" type="checkbox" checked={marcado} disabled={!habilitado} aria-label={`Seleccionar guía ${pedido.plan_numero_guia}`} onChange={()=>alternarPedido(pedido)}/></td><td>{fechaLegible(pedido.plan_fecha_despacho)}</td><td><strong>{pedido.plan_numero_guia}</strong><small>OV {pedido.plan_orden_venta}</small></td><td><strong>{pedido.plan_razon_social}</strong><small>{pedido.cliente_codigo}</small></td><td className="address-cell">{pedido.plan_direccion_entrega}</td><td><strong>{pedido.conductor_nombre||'Sin conductor'}</strong><small>{pedido.vhc_placa||'Sin vehículo'}</small></td><td>{moneda(pedido.plan_monto_despacho)}</td><td><span className={`order-status status-${pedido.plan_estado_pedido.toLowerCase()}`}>{ETIQUETAS_ESTADO[pedido.plan_estado_pedido]||pedido.plan_estado_pedido}</span></td></tr>})}</tbody></table></div>
        <footer className="pagination-bar"><span>Página {paginacion.totalPaginas===0?0:paginacion.pagina} de {paginacion.totalPaginas}</span><div><button className="secondary-button" type="button" disabled={cargando||pagina<=1} onClick={()=>setPagina(actual=>actual-1)}>Anterior</button><button className="secondary-button" type="button" disabled={cargando||pagina>=paginacion.totalPaginas} onClick={()=>setPagina(actual=>actual+1)}>Siguiente</button></div></footer>
      </section>
    </main>
  </div>
}
