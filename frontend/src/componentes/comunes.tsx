import {
  Baby, Briefcase, CalendarRange, ChevronLeft, ChevronRight, Clock, Contrast, Eye, Moon, Palette, Pencil, Search, Sparkles, Sun, Trash2, X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { SelectorFecha } from './SelectorFecha';
import { usePreferencias, type Estilo, type Modo, type Tamano } from '../contexto/preferencias';

// ---------------------------------------------------------------------------
// Ajustes de vista (requisito 5): tema por público, día/noche (automático por la hora), tamaño de letra y contraste
// ---------------------------------------------------------------------------
const ESTILOS: { valor: Estilo; texto: string; icono: ComponentType }[] = [
  { valor: 'ninos', texto: 'Niños', icono: Baby },
  { valor: 'jovenes', texto: 'Jóvenes', icono: Sparkles },
  { valor: 'adultos', texto: 'Adultos', icono: Briefcase },
];
const MODOS: { valor: Modo; texto: string; icono: ComponentType }[] = [
  { valor: 'auto', texto: 'Según la hora', icono: Clock },
  { valor: 'claro', texto: 'Día', icono: Sun },
  { valor: 'oscuro', texto: 'Noche', icono: Moon },
];
const TAMANOS: { valor: Tamano; titulo: string }[] = [
  { valor: 'pequeno', titulo: 'Texto pequeño' },
  { valor: 'normal', titulo: 'Texto mediano' },
  { valor: 'grande', titulo: 'Texto grande' },
];

function Grupo<T extends string>({ titulo, opciones, valor, onCambio }:
  { titulo: string; opciones: { valor: T; texto: string; icono?: ComponentType }[]; valor: T; onCambio: (v: T) => void }) {
  return (
    <fieldset className="ajustes-grupo">
      <legend>{titulo}</legend>
      <div role="radiogroup" aria-label={titulo}>
        {opciones.map((o) => (
          <button key={o.valor} type="button" role="radio" aria-checked={valor === o.valor}
                  className={valor === o.valor ? 'activo' : ''} onClick={() => onCambio(o.valor)}>
            {o.icono && <o.icono />}{o.texto}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function AjustesVista({ claro = false }: { claro?: boolean }) {
  const p = usePreferencias();
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc); };
  }, [abierto]);

  return (
    <div className={`ajustes${claro ? ' claro' : ''}`} ref={caja}>
      <button type="button" className="boton-tema" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}
              title="Apariencia y accesibilidad" aria-label="Apariencia y accesibilidad">
        <Palette />
      </button>
      {abierto && (
        <div className="ajustes-panel" role="dialog" aria-label="Apariencia y accesibilidad">
          <Grupo titulo="Tema" opciones={ESTILOS} valor={p.estilo} onCambio={p.setEstilo} />
          <Grupo titulo="Tamaño de letra" valor={p.tamano} onCambio={p.setTamano}
                 opciones={TAMANOS.map((t) => ({ valor: t.valor, texto: t.titulo.replace('Texto p', 'P').replace('Texto m', 'M').replace('Texto g', 'G') }))} />
          <Grupo titulo="Modo" opciones={MODOS} valor={p.modo} onCambio={p.setModo} />
          <Grupo titulo="Contraste" valor={p.contraste} onCambio={p.setContraste}
                 opciones={[{ valor: 'normal', texto: 'Normal', icono: Contrast }, { valor: 'alto', texto: 'Alto', icono: Eye }]} />
          <small className="ajustes-nota">
            {p.modo === 'auto' ? `Ahora es ${p.tema === 'claro' ? 'de día' : 'de noche'} en su equipo: modo ${p.tema === 'claro' ? 'día' : 'noche'}.` : 'Se recuerda en este navegador.'}
          </small>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Botones de acción: solo símbolo, sin fondo
// ---------------------------------------------------------------------------
type PropsBoton = { onClick: () => void; titulo?: string };

export const BotonVer = ({ onClick, titulo = 'Ver' }: PropsBoton) => (
  <button type="button" className="btn btn-icono btn-ver" onClick={onClick} title={titulo} aria-label={titulo}><Eye /></button>
);
export const BotonEditar = ({ onClick, titulo = 'Editar' }: PropsBoton) => (
  <button type="button" className="btn btn-icono btn-editar" onClick={onClick} title={titulo} aria-label={titulo}><Pencil /></button>
);
export const BotonEliminar = ({ onClick, titulo = 'Eliminar' }: PropsBoton) => (
  <button type="button" className="btn btn-icono btn-eliminar" onClick={onClick} title={titulo} aria-label={titulo}><Trash2 /></button>
);

// ---------------------------------------------------------------------------
// Buscador: solo la lupa; se abre al hacer clic o al pasar el puntero
// ---------------------------------------------------------------------------
/** Buscador siempre abierto, con la lupa dentro del campo (mismo estilo que los íconos de acción). */
export function Buscador({ valor, onCambio, ejemplo = 'Buscar...' }:
  { valor: string; onCambio: (v: string) => void; ejemplo?: string }) {
  return (
    <label className="buscador">
      <Search aria-hidden="true" />
      <input type="search" className="entrada" placeholder={ejemplo} value={valor} aria-label="Buscar"
             onChange={(e) => onCambio(e.target.value)}
             onKeyDown={(e) => { if (e.key === 'Escape') onCambio(''); }} />
    </label>
  );
}

// ---------------------------------------------------------------------------
// Filtro por fechas (desde – hasta) de los listados
// ---------------------------------------------------------------------------
export function FiltroFechas({ titulo, desde, hasta, onCambio }:
  { titulo: string; desde: string; hasta: string; onCambio: (desde: string, hasta: string) => void }) {
  const activo = desde !== '' || hasta !== '';
  return (
    <div className={`filtro-fechas${activo ? ' activo' : ''}`} role="group" aria-label={`Filtrar por fecha: ${titulo}`} title={titulo}>
      <CalendarRange className="filtro-fechas-icono" />
      <SelectorFecha simple valor={desde} max={hasta || undefined} etiqueta={`${titulo} desde`} onCambio={(v) => onCambio(v, hasta)} />
      <span className="filtro-fechas-a">a</span>
      <SelectorFecha simple valor={hasta} min={desde || undefined} etiqueta={`${titulo} hasta`} onCambio={(v) => onCambio(desde, v)} />
      {activo && (
        <button type="button" onClick={() => onCambio('', '')} title="Quitar filtro de fechas" aria-label="Quitar filtro de fechas"><X /></button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Paginación
// ---------------------------------------------------------------------------
export function Paginacion({ pagina, total, porPagina = 15, onCambio }:
  { pagina: number; total: number; porPagina?: number; onCambio: (p: number) => void }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (total === 0) return null;
  const desde = Math.max(1, Math.min(pagina - 2, paginas - 4));
  const visibles = Array.from({ length: Math.min(5, paginas) }, (_, i) => desde + i);
  return (
    <nav className="paginacion" aria-label="Paginación">
      <span>{(pagina - 1) * porPagina + 1}–{Math.min(pagina * porPagina, total)} de {total}</span>
      <div className="paginas">
        <button type="button" className="pagina" disabled={pagina === 1} onClick={() => onCambio(pagina - 1)} aria-label="Anterior"><ChevronLeft /></button>
        {visibles.map((p) => (
          <button key={p} type="button" className={`pagina${p === pagina ? ' activa' : ''}`} onClick={() => onCambio(p)}
                  aria-current={p === pagina ? 'page' : undefined}>{p}</button>
        ))}
        <button type="button" className="pagina" disabled={pagina === paginas} onClick={() => onCambio(pagina + 1)} aria-label="Siguiente"><ChevronRight /></button>
      </div>
    </nav>
  );
}

// ---------------------------------------------------------------------------
// Modal (para formularios cortos, detalles y confirmaciones)
// ---------------------------------------------------------------------------
export function Modal({ titulo, onCerrar, children, pie, ancho }:
  { titulo: string; onCerrar: () => void; children: ReactNode; pie?: ReactNode; ancho?: string }) {
  // Se cierra solo con la X: ni clic afuera ni Esc (evita perder lo escrito por accidente)
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, [onCerrar]);

  // En <body>: así ninguna animación (transform) del contenedor lo deja atrapado
  return createPortal(
    <div className="velo">
      <div className="modal" role="dialog" aria-modal="true" aria-label={titulo} style={ancho ? { ['--modal-ancho' as string]: ancho } : undefined}>
        <div className="modal-cabecera">
          <h3>{titulo}</h3>
          <button type="button" className="btn btn-icono" onClick={onCerrar} aria-label="Cerrar"><X /></button>
        </div>
        <div className="modal-cuerpo">{children}</div>
        {pie && <div className="modal-pie">{pie}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Confirmar({ texto, accion = 'Eliminar', onSi, onNo }:
  { texto: string; accion?: string; onSi: () => Promise<void> | void; onNo: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  return (
    <Modal titulo="Confirmar" onCerrar={onNo} ancho="26rem" pie={
      <div className="pie-formulario">
        <button type="button" className="btn btn-cancelar" onClick={onNo}>Cancelar</button>
        <button type="button" className="btn btn-guardar" disabled={ocupado}
                onClick={async () => { setOcupado(true); try { await onSi(); } finally { setOcupado(false); } }}>
          {ocupado && <span className="giro" />}{accion}
        </button>
      </div>
    }>
      <p>{texto}</p>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Etiquetas de estado
// ---------------------------------------------------------------------------
const COLORES: Record<string, string> = {
  pendiente: 'var(--ambar)', aprobada: 'var(--azul)', aprobado: 'var(--verde)', pagada: 'var(--verde)', pagado: 'var(--verde)',
  rechazada: 'var(--rojo)', rechazado: 'var(--rojo)', anulado: 'var(--texto-tenue)', vencida: 'var(--rojo)',
  programada: 'var(--azul)', publicada: 'var(--verde)', cancelada: 'var(--texto-tenue)',
  detectada: 'var(--ambar)', denunciada: 'var(--rojo)', descartada: 'var(--texto-tenue)',
  login_ok: 'var(--verde)', login_fallido: 'var(--rojo)', logout: 'var(--texto-tenue)', acceso: 'var(--azul)',
  true: 'var(--verde)', false: 'var(--texto-tenue)',
};
const TEXTOS: Record<string, string> = {
  login_ok: 'Login aceptado', login_fallido: 'Login fallido', logout: 'Cierre de sesión', acceso: 'Acceso', true: 'Activo', false: 'Inactivo',
};

export function Estado({ valor, texto }: { valor: string | boolean; texto?: string }) {
  const clave = String(valor);
  const etiqueta = texto ?? TEXTOS[clave] ?? clave.charAt(0).toUpperCase() + clave.slice(1).toLowerCase();
  return <span className="estado" style={{ ['--color' as string]: COLORES[clave] }}>{etiqueta}</span>;
}

/** Una cotización aprobada (o ya pagada) es un contrato. */
export const esContrato = (estado?: unknown) => estado === 'aprobada' || estado === 'pagada';
export const nombreCotizacion = (c: { id?: unknown; estado?: unknown }) => `${esContrato(c.estado) ? 'Contrato' : 'Cotización'} #${c.id}`;
export const rutaCotizacion = (c: { id?: unknown; estado?: unknown }) => `/panel/${esContrato(c.estado) ? 'contratos' : 'cotizaciones'}/${c.id}`;

/** Carga en modo esqueleto: filas grises que laten (sin giro ni degradado). */
export const Cargando = ({ filas = 5 }: { filas?: number }) => (
  <div className="esqueleto" role="status" aria-label="Cargando">
    {Array.from({ length: filas }, (_, i) => (
      <div key={i} className="esqueleto-fila"><span /><span /><span /></div>
    ))}
  </div>
);

// ---------------------------------------------------------------------------
// Formatos
// ---------------------------------------------------------------------------
export const fechaHora = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('es-BO', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
export const fecha = (iso?: string | null) =>
  iso ? new Date(iso.length === 10 ? `${iso}T00:00` : iso).toLocaleDateString('es-BO', { dateStyle: 'medium' }) : '—';
export const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
/** 1500 -> "1.500"; montos en bolivianos con hasta 2 decimales. */
export const bs = (v: string | number) => Number(v).toLocaleString('es-BO', { maximumFractionDigits: 3 });
