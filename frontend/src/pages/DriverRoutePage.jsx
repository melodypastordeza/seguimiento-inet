import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../services/api';

const ETIQUETAS_RUTA = {ASIGNADA:'Asignada',EN_CURSO:'En curso',FINALIZADA:'Finalizada',CANCELADA:'Cancelada',BORRADOR:'Borrador'};
const ETIQUETAS_PEDIDO = {ASIGNADO:'Asignado',EN_RUTA:'En ruta',ENTREGADO:'Entregado',RECHAZADO:'Rechazado',REPROGRAMADO:'Reprogramado'};

function fechaLocal(){const hoy=new Date();const anio=hoy.getFullYear();const mes=String(hoy.getMonth()+1).padStart(2,'0');const dia=String(hoy.getDate()).padStart(2,'0');return `${anio}-${mes}-${dia}`}
function fechaLegible(valor){if(!valor)return'—';const partes=String(valor).substring(0,10).split('-');return partes.length===3?`${partes[2]}/${partes[1]}/${partes[0]}`:valor}

export function DriverRoutePage(){
  const [fecha,setFecha]=useState(fechaLocal);
  const [datos,setDatos]=useState(null);
  const [cargando,setCargando]=useState(true);
  const [iniciando,setIniciando]=useState(false);
  const [error,setError]=useState('');
  const [aviso,setAviso]=useState('');

  const cargarRuta=useCallback(async()=>{setCargando(true);setError('');try{setDatos(await apiFetch(`/conductor/mi-ruta?fecha=${fecha}`))}catch(err){setDatos(null);setError(err.message)}finally{setCargando(false)}},[fecha]);
  useEffect(()=>{let activa=true;apiFetch(`/conductor/mi-ruta?fecha=${fecha}`).then(respuesta=>{if(activa)setDatos(respuesta)}).catch(err=>{if(activa){setDatos(null);setError(err.message)}}).finally(()=>{if(activa)setCargando(false)});return()=>{activa=false}},[fecha]);

  async function iniciarRuta(){if(!datos?.ruta)return;setIniciando(true);setError('');setAviso('');try{const respuesta=await apiFetch(`/conductor/rutas/${datos.ruta.rut_id}/iniciar`,{method:'PUT'});setAviso(respuesta.mensaje);await cargarRuta()}catch(err){setError(err.message)}finally{setIniciando(false)}}

  const ruta=datos?.ruta;const resumen=datos?.resumen||{total:0,completados:0,pendientes:0};
  return <div className="driver-page">
    <div className="driver-heading"><div><p className="eyebrow">Módulo del conductor</p><h1>Mi ruta</h1><p>Consulta y atiende las entregas asignadas.</p></div><label className="driver-date"><span>Fecha de ruta</span><input type="date" value={fecha} onChange={e=>{setCargando(true);setError('');setFecha(e.target.value)}}/></label></div>
    {error&&<div className="form-error" role="alert">{error}</div>}{aviso&&<div className="success-panel driver-notice"><strong>{aviso}</strong></div>}
    {cargando?<section className="driver-empty"><span className="driver-empty-icon">↻</span><h2>Cargando ruta…</h2></section>:!ruta?<section className="driver-empty"><span className="driver-empty-icon">▤</span><h2>Sin ruta asignada</h2><p>{datos?.mensaje||`No hay una ruta disponible para el ${fechaLegible(fecha)}.`}</p></section>:<>
      <section className="driver-route-card"><div className="driver-route-main"><div><p className="eyebrow">Ruta asignada</p><h2>{ruta.rut_codigo}</h2><p>{fechaLegible(ruta.rut_fecha_ruta)} · Vehículo <strong>{ruta.vhc_placa}</strong>{ruta.vhc_marca?` · ${ruta.vhc_marca}`:''}</p></div><span className={`route-state route-${ruta.rut_estado.toLowerCase()}`}>{ETIQUETAS_RUTA[ruta.rut_estado]||ruta.rut_estado}</span></div>{ruta.rut_observaciones&&<p className="route-observation">{ruta.rut_observaciones}</p>}{ruta.rut_estado==='ASIGNADA'&&<button type="button" className="primary-button start-route-button" onClick={iniciarRuta} disabled={iniciando}>{iniciando?'Iniciando…':'Iniciar ruta'}</button>}</section>
      <section className="driver-stats"><article><span>Total de visitas</span><strong>{resumen.total}</strong></article><article><span>Completadas</span><strong>{resumen.completados}</strong></article><article><span>Pendientes</span><strong>{resumen.pendientes}</strong></article></section>
      <section className="driver-orders-section"><div className="driver-section-title"><div><p className="eyebrow">Secuencia de entrega</p><h2>Visitas programadas</h2></div><span>{datos.pedidos.length} pedido{datos.pedidos.length===1?'':'s'}</span></div><div className="driver-orders-list">{datos.pedidos.map(pedido=><Link to={`/conductor/pedidos/${pedido.plan_id}`} className="driver-order-card" key={pedido.plan_id}><span className="driver-sequence">{pedido.asig_secuencia}</span><div className="driver-order-copy"><div className="driver-order-top"><strong>{pedido.plan_razon_social}</strong><span className={`order-status status-${pedido.plan_estado_pedido.toLowerCase()}`}>{ETIQUETAS_PEDIDO[pedido.plan_estado_pedido]||pedido.plan_estado_pedido}</span></div><span>Guía {pedido.plan_numero_guia} · OV {pedido.plan_orden_venta}</span><p>{pedido.plan_direccion_entrega}</p>{pedido.asig_hora_estimada&&<small>Hora estimada: {String(pedido.asig_hora_estimada).substring(0,5)}</small>}</div><span className="driver-order-arrow">›</span></Link>)}</div></section>
    </>}
  </div>
}
