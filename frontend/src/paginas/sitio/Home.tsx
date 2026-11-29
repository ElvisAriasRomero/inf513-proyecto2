import { ArrowRight, BarChart3, ClipboardCheck, CreditCard, MapPin, Megaphone, Navigation, Phone, Radio, Tv } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { listarTodo } from '../../api/cliente';
import type { Servicio } from '../../api/tipos';
import { bs } from '../../componentes/comunes';
import { CIUDAD, COMO_LLEGAR, DIRECCION, UBICACION_MAPS, enlaceWhatsapp, IconoWhatsapp, LISTA_REDES, TELEFONO, TELEFONO_VISIBLE } from '../../componentes/Logo';
import { useSesion } from '../../contexto/sesion';

/** Enlace para cotizar un servicio: con sesión va al cotizador; sin sesión, a ingresar y luego vuelve. */
export function useEnlaceCotizar() {
  const { usuario, puede } = useSesion();
  return (servicio?: number) => {
    const destino = `/panel/cotizaciones/nueva${servicio ? `?servicio=${servicio}` : ''}`;
    if (!usuario) return `/ingresar?volver=${encodeURIComponent(destino)}`;
    return puede('cotizaciones.crear') ? destino : '/panel';
  };
}

// ---------------------------------------------------------------------------
// Portada: fondo azul noche plano con cuadrícula, logo en un panel de vidrio y una palabra que rota
// ---------------------------------------------------------------------------
const PALABRAS = ['TV ABIERTA', 'FACEBOOK', 'INSTAGRAM', 'TIKTOK', 'YOUTUBE'];

function Portada() {
  const seccion = useRef<HTMLElement>(null);
  const [indice, setIndice] = useState(0);
  const cotizar = useEnlaceCotizar();

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setIndice((i) => (i + 1) % PALABRAS.length), 2400);
    return () => clearInterval(id);
  }, []);

  const mover = (e: React.PointerEvent) => {
    const caja = seccion.current?.getBoundingClientRect();
    if (!caja) return;
    seccion.current!.style.setProperty('--x', `${e.clientX - caja.left}px`);
    seccion.current!.style.setProperty('--y', `${e.clientY - caja.top}px`);
  };

  return (
    <section ref={seccion} className="portada portada-tvu" onPointerMove={mover}>
      <div className="portada-rejilla" aria-hidden="true" />
      <div className="portada-luz" aria-hidden="true" />
      <div className="portada-franja" aria-hidden="true"><span /><span /></div>

      <div className="portada-contenido">
        <span className="sello"><Radio size={15} /> En vivo desde la UAGRM · {CIUDAD}</span>
        <h1 className="titular">
          <span className="linea"><span>Tu marca en</span></span>
          <span className="linea"><span>Canal 11 y en</span></span>
          <span className="linea rotador" aria-live="polite">
            <span key={indice} className="palabra"><span className="palabra-texto">{PALABRAS[indice]}</span></span>
          </span>
        </h1>
        <p className="bajada">Spots en la señal abierta, menciones en programas en vivo, reels y posts en las redes del canal universitario. Cotiza en línea y paga en un solo pago o en cuotas.</p>
        <div className="portada-acciones">
          <Link to={cotizar()} className="btn btn-principal btn-grande">Cotizar publicidad <ArrowRight /></Link>
          <Link to="/#servicios" className="btn btn-vidrio btn-grande">Ver servicios</Link>
        </div>
      </div>

      <figure className="portada-logo" aria-hidden="true">
        <img src={`${import.meta.env.BASE_URL}img/logo-tvu.webp`} alt="" fetchPriority="high" />
        <figcaption><span className="punto-vivo" /> Señal abierta · Canal 11</figcaption>
      </figure>

      <dl className="portada-datos">
        <div><dt>27 mil seguidores</dt><dd>En la página de Facebook del canal</dd></div>
        <div><dt>TV + 4 redes</dt><dd>Señal abierta, Facebook, Instagram, TikTok y YouTube</dd></div>
        <div><dt>Pago en línea</dt><dd>Tarjeta o efectivo, en un pago o en cuotas</dd></div>
      </dl>
    </section>
  );
}

const PASOS = [
  { icono: Megaphone, titulo: 'Elige los espacios', texto: 'Spots de TV, menciones en vivo, reels, historias o un paquete.' },
  { icono: ClipboardCheck, titulo: 'Cotiza y aprueba', texto: 'Armas la cotización en línea; al aprobarla se genera tu plan de pagos.' },
  { icono: CreditCard, titulo: 'Paga como prefieras', texto: 'Pago único o en cuotas mensuales, con tarjeta o en efectivo.' },
  { icono: BarChart3, titulo: 'Al aire y métricas', texto: 'Subes tu material, lo programamos y ves las vistas de cada publicación.' },
];

export function Home() {
  const [servicios, setServicios] = useState<Servicio[] | null>(null);
  const cotizar = useEnlaceCotizar();

  useEffect(() => { listarTodo<Servicio>('/servicios').then(setServicios).catch(() => setServicios([])); }, []);

  return (
    <main>
      <Portada />

      <section id="servicios" className="seccion">
        <header className="seccion-encabezado">
          <span className="antetitulo">Servicios</span>
          <h2>Espacios publicitarios del canal</h2>
          <p>Precios por unidad. Combínalos en una sola cotización.</p>
        </header>
        <div className="servicios">
          {(servicios ?? []).slice(0, 6).map((s) => (
            <article key={s.id} className="servicio">
              <span className="servicio-icono">{/tv|spot|vivo|transmis/i.test(s.nombre) ? <Tv /> : <Megaphone />}</span>
              <h3>{s.nombre}</h3>
              <p>{s.descripcion}</p>
              <p className="servicio-precio"><strong>{bs(s.precio)} Bs</strong></p>
              <Link to={cotizar(s.id)} className="servicio-enlace">Cotizar <ArrowRight size={14} /></Link>
            </article>
          ))}
        </div>
        <p className="seccion-mas"><Link to="/servicios" className="btn btn-secundario">Ver todos los servicios <ArrowRight /></Link></p>
      </section>

      <section id="como" className="seccion">
        <header className="seccion-encabezado">
          <span className="antetitulo">Cómo funciona</span>
          <h2>De la idea al aire, en cuatro pasos</h2>
        </header>
        <ol className="proceso">
          {PASOS.map((p, i) => (
            <li key={p.titulo}>
              <span className="proceso-numero">{String(i + 1).padStart(2, '0')}</span>
              <p.icono />
              <h3>{p.titulo}</h3>
              <p>{p.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="redes" className="seccion">
        <header className="seccion-encabezado">
          <span className="antetitulo">Síguenos</span>
          <h2>Nuestras redes</h2>
          <p>Además de la señal abierta del canal 11, estamos en todas estas redes.</p>
        </header>
        <div className="redes">
          {LISTA_REDES.map((r) => (
            <a key={r.nombre} href={r.url} target="_blank" rel="noreferrer" className={`red red-${r.nombre.toLowerCase()}`}>
              <span className="red-icono"><r.icono /></span>
              <span><strong>{r.nombre}</strong><small>{r.usuario}</small></span>
              <ArrowRight className="red-flecha" />
            </a>
          ))}
        </div>
      </section>

      <section id="ubicacion" className="seccion">
        <header className="seccion-encabezado">
          <span className="antetitulo">Ubicación</span>
          <h2>Visítanos en el canal</h2>
          <p>{DIRECCION}, {CIUDAD}.</p>
        </header>
        <div className="ubicacion ubicacion-tvu">
          {/* Imagen liviana (sin mapa externo): al hacer clic abre Google Maps */}
          <a href={UBICACION_MAPS} target="_blank" rel="noreferrer" aria-label="Abrir la ubicación del Canal 11 en Google Maps">
            <img src={`${import.meta.env.BASE_URL}img/ubicacion-mapa.webp`} alt="Mapa: Canal 11 TV Universitaria dentro de la UAGRM, sobre la Av. Hernando Sanabria" loading="lazy" />
          </a>
          <div className="ubicacion-tarjeta">
            <div className="ubicacion-cabeza">
              <span className="dato-icono"><MapPin /></span>
              <div>
                <h3>Canal 11 TV Universitaria</h3>
                <p>{DIRECCION}</p>
              </div>
            </div>
            <div className="ubicacion-acciones">
              <a href={COMO_LLEGAR} target="_blank" rel="noreferrer" className="btn btn-principal"><Navigation /> Cómo llegar</a>
              <a href={UBICACION_MAPS} target="_blank" rel="noreferrer" className="btn btn-secundario">Abrir en Google Maps</a>
            </div>
          </div>
        </div>
      </section>

      <section id="contacto" className="seccion">
        <div className="contacto-tvu">
          <div>
            <span className="antetitulo">Contacto</span>
            <h2>Hablemos de tu campaña</h2>
            <p>Te ayudamos a elegir el horario y la red que mejor llegan a tu público universitario.</p>
            <div className="portada-acciones">
              <Link to={cotizar()} className="btn btn-principal btn-grande">Cotizar en línea <ArrowRight /></Link>
            </div>
          </div>
          <div className="contacto-datos">
            <a className="dato" href={`tel:+591${TELEFONO}`}>
              <span className="dato-icono"><Phone /></span>
              <div><h3>Teléfono</h3><p>{TELEFONO_VISIBLE}</p><small>Lunes a viernes</small></div>
            </a>
            <a className="dato" href={enlaceWhatsapp()} target="_blank" rel="noreferrer">
              <span className="dato-icono whatsapp"><IconoWhatsapp /></span>
              <div><h3>WhatsApp</h3><p>{TELEFONO_VISIBLE}</p><small>Respuesta en el día</small></div>
            </a>
            <div className="dato">
              <span className="dato-icono"><CreditCard /></span>
              <div><h3>Pagos en línea</h3><p>Tarjeta o efectivo, en un pago o en cuotas</p><small>Desde tu panel de anunciante</small></div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
