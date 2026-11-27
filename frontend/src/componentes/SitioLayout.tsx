/** Página pública: barra con el menú dinámico y el buscador (requisito 9), pie con redes. */
import { LayoutDashboard, LogIn, Menu, Phone, Search, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useSesion } from '../contexto/sesion';
import { AjustesVista } from './comunes';
import { CIUDAD, DESCRIPCION, enlaceWhatsapp, IconoWhatsapp, LEMA, LISTA_REDES, Logo, NOMBRE, TELEFONO, TELEFONO_VISIBLE } from './Logo';

/** Buscador del encabezado: busca servicios, cuentas y publicaciones (y, con sesión, cotizaciones). */
function BuscadorSitio({ claro }: { claro: boolean }) {
  const navegar = useNavigate();
  const [parametros] = useSearchParams();
  const [texto, setTexto] = useState(parametros.get('q') ?? '');
  const [error, setError] = useState('');
  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const q = texto.trim();
    if (q.length < 2) return setError('Escriba al menos 2 letras.');
    setError('');
    navegar(`/buscar?q=${encodeURIComponent(q)}`);
  };
  return (
    <form role="search" className={`buscador-sitio${claro ? ' claro' : ''}${error ? ' con-error' : ''}`} onSubmit={enviar} noValidate>
      <Search aria-hidden="true" />
      <input type="search" value={texto} maxLength={60} placeholder="Buscar spots, reels, programas..." aria-label="Buscar en el sitio"
             aria-invalid={!!error} title={error || undefined} onChange={(e) => { setTexto(e.target.value); setError(''); }} />
      {error && <span className="buscador-error" role="alert">{error}</span>}
    </form>
  );
}

/** Secciones fijas del inicio que van en la barra además de las del menú de la BD. */
const EXTRA = [
  { id: -1, titulo: 'Cómo funciona', seccion: 'como' },
  { id: -2, titulo: 'Ubicación', seccion: 'ubicacion' },
  { id: -3, titulo: 'Contacto', seccion: 'contacto' },
];

export function SitioLayout() {
  const { usuario, menu } = useSesion();
  const [solido, setSolido] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const { pathname, hash } = useLocation();
  const enPortada = pathname === '/';
  const claro = !solido && enPortada && !abierto;   // barra transparente sobre la portada oscura

  // Menú dinámico: las opciones públicas sin submenú (Inicio, Servicios...) vienen de la tabla menus.
  // En la barra cada una baja a su sección del inicio (/servicios -> /#servicios); la página completa
  // de servicios se abre solo con el botón "Ver todos los servicios".
  const publicas = menu.filter((m) => m.ruta && m.hijos.length === 0)
    .map((m) => ({ id: m.id, titulo: m.titulo, seccion: m.ruta === '/' ? '' : m.ruta!.slice(1) }));
  const enlaces = [...publicas, ...EXTRA.filter((e) => !publicas.some((p) => p.seccion === e.seccion))];

  // Marca en la barra la sección que se está viendo (la que cruza la mitad de la pantalla)
  const [activa, setActiva] = useState('');
  useEffect(() => {
    if (!enPortada) return setActiva('');
    const secciones = enlaces.map((e) => e.seccion && document.getElementById(e.seccion)).filter(Boolean) as HTMLElement[];
    const observador = new IntersectionObserver((entradas) => {
      for (const e of entradas) if (e.isIntersecting) setActiva(e.target.id);
    }, { rootMargin: '-45% 0px -50% 0px' });
    secciones.forEach((x) => observador.observe(x));
    const arriba = () => { if (window.scrollY < window.innerHeight * .4) setActiva(''); };
    window.addEventListener('scroll', arriba, { passive: true });
    return () => { observador.disconnect(); window.removeEventListener('scroll', arriba); };
  }, [enPortada, enlaces.length]);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const alDesplazar = () => setSolido(window.scrollY > 40);
    alDesplazar();
    window.addEventListener('scroll', alDesplazar, { passive: true });
    return () => window.removeEventListener('scroll', alDesplazar);
  }, []);

  // Al ir a una sección (/#servicios) baja hasta ella y quita el # de la dirección:
  // así se puede volver a hacer clic en el mismo enlace y, al recargar, la página abre arriba.
  const navegar = useNavigate();
  const quitandoAncla = useRef(false);
  useEffect(() => {
    setAbierto(false);
    if (hash) {
      document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth' });
      quitandoAncla.current = true;
      navegar(pathname, { replace: true });
    } else if (quitandoAncla.current) quitandoAncla.current = false;
    else window.scrollTo(0, 0);
  }, [pathname, hash, navegar]);

  const destino = (seccion: string) => (seccion ? `/#${seccion}` : '/');
  const esActiva = (seccion: string) => enPortada && activa === seccion;

  return (
    <div className="sitio">
      <a href="#contenido" className="saltar">Saltar al contenido</a>
      <header className={`nav${claro ? '' : ' solida'}`}>
        <div className="nav-contenido">
          <Link to="/" className="nav-logo" aria-label={`${NOMBRE}, inicio`}>
            <Logo fondo={claro ? 'oscuro' : 'auto'} />
          </Link>
          <nav className={`nav-enlaces${abierto ? ' abierto' : ''}`} aria-label="Menú principal">
            {enlaces.map((e) => (
              <Link key={e.id} to={destino(e.seccion)} className={`nav-enlace${esActiva(e.seccion) ? ' activo' : ''}`}
                    aria-current={esActiva(e.seccion) ? 'location' : undefined}>{e.titulo}</Link>
            ))}
          </nav>
          <BuscadorSitio claro={claro} />
          <div className="nav-derecha">
            <AjustesVista claro={claro} />
            {usuario ? (
              <Link to="/panel" className="btn nav-acceso" title="Ir a mi panel"><LayoutDashboard /><span>Mi panel</span></Link>
            ) : (
              <>
                <Link to="/ingresar" className="btn nav-acceso" title="Ingresar"><LogIn /><span>Ingresar</span></Link>
                <Link to="/registro" className="btn btn-registro nav-registro" title="Crear cuenta"><UserPlus /><span>Crear cuenta</span></Link>
              </>
            )}
            <button type="button" className="nav-menu" onClick={() => setAbierto(!abierto)} aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}
                    aria-expanded={abierto}>
              {abierto ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>

      <div id="contenido"><Outlet /></div>

      <footer className="pie">
        <div className="pie-contenido">
          <div className="pie-marca">
            <Logo fondo="oscuro" />
            <p>{DESCRIPCION}. Publicidad en TV abierta y en nuestras redes. {CIUDAD}.</p>
            <div className="pie-redes">
              {LISTA_REDES.map((r) => (
                <a key={r.nombre} href={r.url} target="_blank" rel="noreferrer" aria-label={r.nombre} title={`${r.nombre}: ${r.usuario}`}><r.icono /></a>
              ))}
            </div>
          </div>
          <div>
            <h4>Explorar</h4>
            <ul>
              {enlaces.map((e) => <li key={e.id}><Link to={destino(e.seccion)}>{e.titulo}</Link></li>)}
              <li><Link to="/terminos">Términos y privacidad</Link></li>
            </ul>
          </div>
          <div>
            <h4>Contacto</h4>
            <ul>
              <li><a href={`tel:+591${TELEFONO}`}><span className="pie-icono"><Phone /></span> {TELEFONO_VISIBLE}</a></li>
              <li><a href={enlaceWhatsapp()} target="_blank" rel="noreferrer"><span className="pie-icono whatsapp"><IconoWhatsapp /></span> WhatsApp</a></li>
              {LISTA_REDES.map((r) => (
                <li key={r.nombre}><a href={r.url} target="_blank" rel="noreferrer"><span className="pie-icono"><r.icono /></span> {r.usuario}</a></li>
              ))}
            </ul>
          </div>
        </div>
        <div className="pie-copia">
          <span>© {new Date().getFullYear()} {NOMBRE} · {LEMA}</span>
          <Link to="/terminos"><ShieldCheck size={14} /> Privacidad</Link>
        </div>
      </footer>
    </div>
  );
}
