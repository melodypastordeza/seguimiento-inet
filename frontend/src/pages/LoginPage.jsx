import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import logoInet from '../assets/inet-logo.webp';
import { useAuth } from '../hooks/useAuth';

export function LoginPage() {
  const navigate = useNavigate();
  const { autenticado, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  if (autenticado) return <Navigate to="/inicio" replace />;

  async function manejarEnvio(evento) {
    evento.preventDefault();
    setError('');
    setCargando(true);
    try {
      await login(email, password);
      navigate('/inicio', { replace: true });
    } catch (errorSolicitud) {
      setError(errorSolicitud.message || 'No fue posible iniciar sesión');
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-brand-panel">
        <img src={logoInet} alt="INET S.A.C." className="brand-logo-panel" />
        <div className="brand-message">
          <p className="eyebrow">Control logístico</p>
          <h1>Seguimiento de pedidos en un solo lugar</h1>
          <p>Consulta rutas, registra entregas y mantén informada a toda la operación.</p>
        </div>
        <p className="brand-footer">Plataforma interna de seguimiento de pedidos</p>
      </section>
      <section className="login-form-panel">
        <div className="login-card">
          <div className="mobile-brand"><img src={logoInet} alt="INET S.A.C." className="brand-logo-mobile" /></div>
          <div className="login-heading"><p className="eyebrow">Bienvenido</p><h2>Iniciar sesión</h2><p>Ingresa con las credenciales asignadas.</p></div>
          <form onSubmit={manejarEnvio}>
            <label className="field-label" htmlFor="email">Correo electrónico</label>
            <input id="email" name="email" type="email" autoComplete="username" placeholder="usuario@inet.com.pe" value={email} onChange={(evento) => setEmail(evento.target.value)} disabled={cargando} required />
            <label className="field-label" htmlFor="password">Contraseña</label>
            <div className="password-field"><input id="password" name="password" type={mostrarPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Ingresa tu contraseña" value={password} onChange={(evento) => setPassword(evento.target.value)} disabled={cargando} required /><button type="button" className="password-toggle" onClick={() => setMostrarPassword((valor) => !valor)} aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{mostrarPassword ? 'Ocultar' : 'Mostrar'}</button></div>
            {error && <div className="form-error" role="alert">{error}</div>}
            <button type="submit" className="primary-button" disabled={cargando}>{cargando ? 'Ingresando…' : 'Ingresar'}</button>
          </form>
          <p className="login-help">Si no puedes acceder, comunícate con el administrador del sistema.</p>
        </div>
      </section>
    </main>
  );
}
