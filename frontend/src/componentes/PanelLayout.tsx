/** Panel: barra lateral armada con el MENÚ DINÁMICO de la base de datos (tabla menus, filtrada por la matriz de acceso). */
import {
  BarChart3, Calendar, FileBarChart, ChevronsLeft, ChevronsRight, CircleDot, ClipboardList, FileImage, Globe, History, House,
  LayoutDashboard, LayoutGrid, LogOut, Megaphone, Menu as IconoMenu, ScrollText, Share2, Shield, ShieldAlert, ShieldCheck, UserRound, Users, Wallet,
} from 'lucide-react';
import { useEffect, useState, type ComponentType } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useSesion } from '../contexto/sesion';
import { AjustesVista } from './comunes';
import { Notificaciones } from './Notificaciones';
import { Logo } from './Logo';

/** Ícono por ruta del menú (el nombre del ícono de cada grupo también viene de la BD). */
const ICONOS: Record<string, ComponentType> = {
  '/cotizaciones': ClipboardList, '/materiales': FileImage, '/pautas': Calendar, '/cuentas': Share2, '/paginas': ShieldAlert,
  '/plan-pagos': Wallet, '/pagos': History,
  '/reportes': FileBarChart, '/bitacora': ScrollText,
  '/usuarios': Users, '/roles': ShieldCheck, '/servicios': Megaphone,
  calendar: Calendar, wallet: Wallet, chart: BarChart3, shield: Shield, home: House, megaphone: Megaphone,
};
const icono = (clave?: string | null) => ICONOS[clave ?? ''] ?? CircleDot;

const CLAVE_MINI = 'tvu_menu_mini';

export function PanelLayout() {
  const { usuario, rol, salir, menu, puede } = useSesion();
  const [mini, setMini] = useState(() => { try { return localStorage.getItem(CLAVE_MINI) === '1'; } catch { return false; } });
  const [abiertoMovil, setAbiertoMovil] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setAbiertoMovil(false), [pathname]);
  useEffect(() => { try { localStorage.setItem(CLAVE_MINI, mini ? '1' : '0'); } catch { /* sin almacenamiento */ } }, [mini]);

  const nombre = usuario ? `${usuario.nombres} ${usuario.apellidos}` : '';
  const iniciales = nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

  // Grupos del menú (Publicidad, Pagos, Reportes, Seguridad): las rutas de la BD viven bajo /panel
  const grupos = menu.filter((m) => m.hijos.length > 0);
  const general = [
    { ruta: '/panel', texto: 'Dashboard', icono: LayoutDashboard },
    { ruta: '/panel/perfil', texto: 'Mi perfil', icono: UserRound },
    ...(puede('servicios.editar') ? [{ ruta: '/panel/servicios', texto: 'Servicios', icono: Megaphone }] : []),
  ];

  return (
    <div className={`panel${mini ? ' mini' : ''}`}>
      <a href="#contenido-panel" className="saltar">Saltar al contenido</a>
      <aside className={`sidebar${abiertoMovil ? ' abierto' : ''}`} aria-label="Menú principal">
        <div className="sidebar-marca">
          <Link to="/" className="sidebar-logo" title="Ir a la página pública"><Logo compacto={mini} fondo="oscuro" /></Link>
          <button type="button" className="minimizar escritorio" onClick={() => setMini(!mini)}
                  aria-label={mini ? 'Expandir menú' : 'Minimizar menú'} title={mini ? 'Expandir menú' : 'Minimizar menú'}>
            {mini ? <ChevronsRight /> : <ChevronsLeft />}
          </button>
          <button type="button" className="minimizar movil" onClick={() => setAbiertoMovil(false)} aria-label="Cerrar menú">
            <ChevronsLeft />
          </button>
        </div>
        <nav className="sidebar-nav">
          <div className="sidebar-seccion">
            <p className="sidebar-titulo">General</p>
            {general.map((o) => (
              <NavLink key={o.ruta} to={o.ruta} end={o.ruta === '/panel'} className="sidebar-opcion" title={mini ? o.texto : undefined}>
                <o.icono /><span>{o.texto}</span>
              </NavLink>
            ))}
          </div>
          {grupos.map((g) => (
            <div key={g.id} className="sidebar-seccion">
              <p className="sidebar-titulo">{g.titulo}</p>
              {g.hijos.map((h) => {
                const Icono = icono(h.ruta);
                return (
                  <NavLink key={h.id} to={`/panel${h.ruta}`} className="sidebar-opcion" title={mini ? h.titulo : undefined}>
                    <Icono /><span>{h.titulo}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-usuario">
          <span className="avatar">{iniciales || <LayoutGrid />}</span>
          <div className="sidebar-datos">
            <strong>{nombre}</strong>
            <span>{rol}</span>
          </div>
          <button type="button" className="salir" onClick={salir} title="Cerrar sesión" aria-label="Cerrar sesión"><LogOut /></button>
        </div>
      </aside>
      {abiertoMovil && <div className="sidebar-velo" onClick={() => setAbiertoMovil(false)} />}

      <div className="panel-principal">
        <header className="topbar">
          <button type="button" className="btn btn-icono abrir-menu" onClick={() => setAbiertoMovil(true)} aria-label="Abrir menú"><IconoMenu /></button>
          <span className="topbar-saludo">Hola, <strong>{usuario?.nombres.split(' ')[0]}</strong> <small className="topbar-rol">{rol}</small></span>
          <Link to="/" className="boton-pagina-publica" title="Ver la página pública">
            <Globe /><span>Página pública</span>
          </Link>
          <Notificaciones />
          <AjustesVista />
        </header>
        <main id="contenido-panel" className="panel-contenido">
          <Outlet />
        </main>
        <footer className="panel-pie">
          <span>Canal 11 TVU · UAGRM</span>
        </footer>
      </div>
    </div>
  );
}
