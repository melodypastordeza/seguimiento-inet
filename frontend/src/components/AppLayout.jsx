import { useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import logoInet from '../assets/inet-logo.webp';

const NOMBRES_ROL = {
  ADMIN_TI: 'Administrador TI',
  PLANIFICADOR: 'Planificador',
  CONDUCTOR: 'Conductor',
  ASESOR: 'Asesor comercial',
  JEFATURA: 'Jefatura'
};

const ICONOS = {
  inicio: '⌂',
  planificacion: '▤',
  importar: '⇧',
  rutas: '↗',
  usuarios: '♙',
  auditoria: '◫',
  seguimiento: '⌕',
  indicadores: '▥',
  evidencias: '▣'
};

const MENUS = {
  ADMIN_TI: [
    ['inicio', 'Inicio', '/inicio'],
    ['planificacion', 'Planificación', '/planificacion'],
    ['importar', 'Importar archivo', '/planificacion/importar'],
    ['seguimiento', 'Seguimiento', '/seguimiento'],
    ['indicadores', 'Indicadores', '/indicadores'],
    ['usuarios', 'Usuarios', '/usuarios'],
    ['auditoria', 'Auditoría', '/auditoria']
  ],
  PLANIFICADOR: [
    ['inicio', 'Inicio', '/inicio'],
    ['planificacion', 'Pedidos y rutas', '/planificacion'],
    ['importar', 'Importar planificación', '/planificacion/importar'],
    ['seguimiento', 'Seguimiento', '/seguimiento'],
    ['indicadores', 'Indicadores', '/indicadores']
  ],
  CONDUCTOR: [
    ['inicio', 'Inicio', '/inicio'],
    ['rutas', 'Mi ruta y entregas', '/conductor/mi-ruta']
  ],
  ASESOR: [
    ['inicio', 'Inicio', '/inicio'],
    ['seguimiento', 'Seguimiento', '/seguimiento']
  ],
  JEFATURA: [
    ['inicio', 'Inicio', '/inicio'],
    ['seguimiento', 'Seguimiento', '/seguimiento'],
    ['indicadores', 'Indicadores', '/indicadores']
  ]
};

const TITULOS = {
  '/inicio': ['Panel principal', 'Inicio'],
  '/planificacion': ['Operación', 'Planificación'],
  '/planificacion/importar': ['Planificación', 'Importar archivo'],
  '/rutas/nueva': ['Rutas', 'Nueva asignación'],
  '/conductor/mi-ruta': ['Conductor', 'Mi ruta'],
  '/seguimiento': ['Consulta', 'Seguimiento'],
  '/usuarios': ['Administración TI', 'Usuarios'],
  '/indicadores': ['Jefatura', 'Indicadores'],
  '/auditoria': ['Administración TI', 'Auditoría']
};

function iniciales(usuario) {
  const partes = [usuario?.nombre, usuario?.apellido].filter(Boolean);
  return partes.map((parte) => parte.charAt(0).toUpperCase()).join('').slice(0, 2) || 'U';
}

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { usuario, logout } = useAuth();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const opciones = MENUS[usuario.rol] || MENUS.CONDUCTOR;
  const tituloDinamico = location.pathname.startsWith('/conductor/pedidos/')
    ? ['Conductor', 'Detalle de entrega']
    : location.pathname.startsWith('/seguimiento/')
      ? ['Seguimiento', 'Detalle del pedido']
      : null;
  const [seccion, pagina] = TITULOS[location.pathname] || tituloDinamico || ['Aplicación', 'Módulo'];

  const nombreCompleto = useMemo(
    () => [usuario.nombre, usuario.apellido].filter(Boolean).join(' '),
    [usuario]
  );

  function cerrarSesion() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className={`corporate-shell ${menuAbierto ? 'menu-open' : ''}`}>
      <aside className="corporate-sidebar" aria-label="Navegación principal">
        <div className="sidebar-brand">
          <div className="sidebar-logo-box">
            <img src={logoInet} alt="INET S.A.C." className="sidebar-logo" />
          </div>
          <span>Sistema de seguimiento de pedidos</span>
        </div>

        <div className="sidebar-menu-block">
          <p className="sidebar-label">MENÚ PRINCIPAL</p>
          <nav className="sidebar-nav">
            {opciones.map(([icono, etiqueta, ruta]) => ruta ? (
              <NavLink
                to={ruta}
                key={`${icono}-${etiqueta}`}
                end={ruta === '/inicio' || ruta === '/planificacion'}
                className={({ isActive }) => {
                  const rutasActivas = ruta === '/planificacion' && location.pathname.startsWith('/rutas');
                  const conductorActivo = ruta === '/conductor/mi-ruta' && location.pathname.startsWith('/conductor/pedidos/');
                  return `side-nav-link ${isActive || rutasActivas || conductorActivo ? 'active' : ''}`;
                }}
                onClick={() => setMenuAbierto(false)}
              >
                <span className="side-nav-icon" aria-hidden="true">{ICONOS[icono]}</span>
                <span>{etiqueta}</span>
              </NavLink>
            ) : (
              <span className="side-nav-link disabled" key={`${icono}-${etiqueta}`} title="Módulo en preparación">
                <span className="side-nav-icon" aria-hidden="true">{ICONOS[icono]}</span>
                <span>{etiqueta}</span>
                <small>Próximamente</small>
              </span>
            ))}
          </nav>
        </div>

        <div className="sidebar-profile">
          <div className="profile-avatar">{iniciales(usuario)}</div>
          <div className="profile-copy">
            <strong>{nombreCompleto}</strong>
            <span>{NOMBRES_ROL[usuario.rol] || usuario.rol}</span>
          </div>
          <button type="button" className="sidebar-logout" onClick={cerrarSesion} title="Cerrar sesión" aria-label="Cerrar sesión">↪</button>
        </div>
      </aside>

      <button type="button" className="sidebar-overlay" aria-label="Cerrar menú" onClick={() => setMenuAbierto(false)} />

      <section className="corporate-main">
        <header className="corporate-topbar">
          <div className="topbar-left">
            <button type="button" className="mobile-menu-button" onClick={() => setMenuAbierto((valor) => !valor)} aria-label="Abrir menú">☰</button>
            <div className="breadcrumb"><span>{seccion}</span><strong>{pagina}</strong></div>
          </div>
          <div className="topbar-user"><div className="topbar-avatar">{iniciales(usuario)}</div><div><strong>{nombreCompleto}</strong><span>{NOMBRES_ROL[usuario.rol] || usuario.rol}</span></div></div>
        </header>
        <div className="app-view"><Outlet /></div>
      </section>
    </div>
  );
}
