import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export function RoleRoute({ roles }) {
  const { usuario } = useAuth();
  return roles.includes(usuario.rol)
    ? <Outlet />
    : <Navigate to="/inicio" replace />;
}

