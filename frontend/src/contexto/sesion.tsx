import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { alCambiarSesion, api, guardarSesion, leerSesion } from '../api/cliente';
import type { OpcionMenu, Sesion, Usuario } from '../api/tipos';

interface ContextoSesion {
  usuario: Usuario | null;
  /** Nombre del rol: "Director", "Encargado", "Cliente"... */
  rol: string;
  iniciar: (sesion: Sesion) => void;
  salir: () => Promise<void>;
  /** ¿El rol tiene este permiso de la matriz de acceso? Ej. puede('cotizaciones.aprobar') */
  puede: (permiso: string) => boolean;
  /** Menú dinámico (tabla menus) ya filtrado por el backend según los permisos */
  menu: OpcionMenu[];
}

const Contexto = createContext<ContextoSesion | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Sesion | null>(leerSesion);
  const [menu, setMenu] = useState<OpcionMenu[]>([]);

  useEffect(() => alCambiarSesion(() => setSesion(leerSesion())), []);

  // Al abrir la app se piden de nuevo los permisos: si la matriz cambió, se aplica sin cerrar sesión
  useEffect(() => {
    if (!leerSesion()) return;
    api.get<Omit<Sesion, 'token'>>('/yo').then((d) => {
      const actual = leerSesion();
      if (actual) guardarSesion({ ...actual, ...d });
    }).catch(() => undefined);
  }, []);

  // El menú cambia con la sesión (sin sesión: solo las opciones públicas)
  const token = sesion?.token;
  useEffect(() => { api.get<OpcionMenu[]>('/menu').then(setMenu).catch(() => setMenu([])); }, [token]);

  const permisos = sesion?.permisos;
  const puede = useCallback((p: string) => (permisos ?? []).includes(p), [permisos]);

  const valor: ContextoSesion = {
    usuario: sesion?.usuario ?? null,
    rol: sesion?.usuario.rol?.nombre ?? '',
    iniciar: guardarSesion,
    salir: async () => {
      await api.post('/logout').catch(() => undefined);   // revoca el token en el servidor
      guardarSesion(null);
    },
    puede,
    menu,
  };
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): ContextoSesion {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useSesion fuera de ProveedorSesion');
  return valor;
}
