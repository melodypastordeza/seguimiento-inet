import { useMemo, useState } from 'react';

import {
  eliminarSesion,
  guardarSesion,
  iniciarSesion,
  obtenerUsuarioGuardado
} from '../services/api';
import { AuthContext } from './AuthContext';

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(
    obtenerUsuarioGuardado
  );

  async function login(email, password) {
    const respuesta = await iniciarSesion(email, password);

    guardarSesion(respuesta.token, respuesta.usuario);
    setUsuario(respuesta.usuario);

    return respuesta.usuario;
  }

  function logout() {
    eliminarSesion();
    setUsuario(null);
  }

  const valor = useMemo(
    () => ({
      usuario,
      autenticado: Boolean(usuario),
      login,
      logout
    }),
    [usuario]
  );

  return (
    <AuthContext.Provider value={valor}>
      {children}
    </AuthContext.Provider>
  );
}

