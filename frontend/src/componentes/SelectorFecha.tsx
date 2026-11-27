/** Selector de fecha (y hora) propio, con el mismo estilo que el Selector: reemplaza al calendario nativo, que no se puede estilizar.
 *  Valor igual que los inputs nativos: 'AAAA-MM-DD' o, con hora, 'AAAA-MM-DDTHH:mm'. El panel se dibuja en <body>. */
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

const SEMANA = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
const HORAS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTOS = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

const dos = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const aFecha = (s: string) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };

/** '2026-11-14' -> '14 nov 2026'; con hora agrega ', 09:30' */
export function textoFecha(valor: string) {
  if (!valor) return '';
  const [f, h] = valor.split('T');
  const t = aFecha(f).toLocaleDateString('es-BO', { day: 'numeric', month: 'short', year: 'numeric' });
  return h ? `${t}, ${h.slice(0, 5)}` : t;
}

interface Props {
  valor: string;
  onCambio: (valor: string) => void;
  conHora?: boolean;
  min?: string;                // 'AAAA-MM-DD'
  max?: string;
  ejemplo?: string;
  id?: string;
  invalido?: boolean;
  etiqueta?: string;           // aria-label cuando no hay <label>
  simple?: boolean;            // solo el texto, sin caja (filtro de fechas del encabezado)
}

export function SelectorFecha({ valor, onCambio, conHora, min, max, ejemplo = 'dd/mm/aaaa', id, invalido, etiqueta, simple }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [posicion, setPosicion] = useState<CSSProperties>({});
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const [fecha, hora = ''] = valor.split('T');
  const hoy = iso(new Date());
  const [mes, setMes] = useState(() => aFecha(fecha || hoy));
  const [hh, mm] = (hora || '09:00').split(':');

  // Debajo del campo (o arriba si no cabe), sin salirse de la pantalla por los costados
  useLayoutEffect(() => {
    if (!abierto || !boton.current) return;
    const caja = boton.current.getBoundingClientRect();
    const ancho = conHora ? 370 : 290, alto = 360;
    const abajo = window.innerHeight - caja.bottom > alto + 12 || caja.top < alto;
    setPosicion({
      position: 'fixed', left: Math.max(8, Math.min(caja.left, window.innerWidth - ancho - 8)), width: Math.min(ancho, window.innerWidth - 16),
      ...(abajo ? { top: caja.bottom + 6 } : { bottom: window.innerHeight - caja.top + 6 }),
    });
  }, [abierto, conHora]);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (!boton.current?.contains(e.target as Node) && !panel.current?.contains(e.target as Node)) setAbierto(false);
    };
    const cerrar = (e: Event) => { if (!panel.current?.contains(e.target as Node)) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAbierto(false); boton.current?.focus(); } };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    window.addEventListener('scroll', cerrar, true);
    window.addEventListener('resize', cerrar);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla);
      window.removeEventListener('scroll', cerrar, true);
      window.removeEventListener('resize', cerrar);
    };
  }, [abierto]);

  // Hora y minuto elegidos a la vista al abrir
  useEffect(() => {
    // Solo se desplaza la columna (scrollIntoView movería también la página y cerraría el panel)
    if (abierto) panel.current?.querySelectorAll<HTMLElement>('.fecha-hora .marcada').forEach((b) => {
      const col = b.parentElement!;
      col.scrollTop = b.offsetTop - col.offsetTop - col.clientHeight / 2 + b.offsetHeight / 2;
    });
  }, [abierto, valor]);

  const abrir = () => { setMes(aFecha(fecha || hoy)); setAbierto(true); };
  const fuera = (d: string) => (!!min && d < min) || (!!max && d > max);

  const elegirDia = (d: string) => {
    if (conHora) onCambio(`${d}T${hh}:${mm}`);
    else { onCambio(d); setAbierto(false); boton.current?.focus(); }
  };
  const elegirHora = (h: string, m: string) => onCambio(`${fecha || hoy}T${h}:${m}`);
  /** "Ahora": hoy con la hora actual, subida al siguiente múltiplo de 5 min (los de la columna de minutos) */
  const ahora = () => {
    const d = new Date();
    d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
    setMes(new Date(d.getFullYear(), d.getMonth(), 1));
    onCambio(`${iso(d)}T${dos(d.getHours())}:${dos(d.getMinutes())}`);
  };

  // 6 semanas desde el lunes anterior al día 1
  const inicio = new Date(mes.getFullYear(), mes.getMonth(), 1 - ((new Date(mes.getFullYear(), mes.getMonth(), 1).getDay() + 6) % 7));
  const dias = Array.from({ length: 42 }, (_, i) => new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i));
  const mover = (n: number) => setMes(new Date(mes.getFullYear(), mes.getMonth() + n, 1));

  return (
    <>
      <button ref={boton} type="button" id={id} aria-haspopup="dialog" aria-expanded={abierto} aria-label={etiqueta}
              aria-invalid={invalido || undefined}
              className={simple ? `fecha-simple${valor ? '' : ' vacia'}` : `selector${invalido ? ' invalida' : ''}${abierto ? ' abierto' : ''}`}
              onClick={() => (abierto ? setAbierto(false) : abrir())}>
        <span className={valor ? 'selector-valor' : 'selector-vacio'}>{valor ? textoFecha(valor) : (conHora ? `${ejemplo} --:--` : ejemplo)}</span>
        {!simple && <CalendarDays className="selector-flecha" />}
      </button>

      {abierto && createPortal(
        <div ref={panel} className="selector-lista fecha-panel" style={posicion} role="dialog" aria-label={etiqueta ?? 'Elegir fecha'}>
          <div className="fecha-cuerpo">
            <div className="fecha-calendario">
              <div className="fecha-cabecera">
                <button type="button" onClick={() => mover(-1)} aria-label="Mes anterior"><ChevronLeft /></button>
                <strong>{mes.toLocaleDateString('es-BO', { month: 'long' }).replace(/^./, (c) => c.toUpperCase())} {mes.getFullYear()}</strong>
                <button type="button" onClick={() => mover(1)} aria-label="Mes siguiente"><ChevronRight /></button>
              </div>
              <div className="fecha-dias">
                {SEMANA.map((s) => <span key={s} className="fecha-semana">{s}</span>)}
                {dias.map((d) => {
                  const v = iso(d);
                  return (
                    <button key={v} type="button" disabled={fuera(v)} aria-label={d.toLocaleDateString('es-BO', { dateStyle: 'full' })}
                            aria-pressed={v === fecha}
                            className={`${d.getMonth() !== mes.getMonth() ? 'otro-mes' : ''}${v === hoy ? ' hoy' : ''}${v === fecha ? ' marcada' : ''}`}
                            onClick={() => elegirDia(v)}>{d.getDate()}</button>
                  );
                })}
              </div>
            </div>
            {conHora && (
              <div className="fecha-hora" aria-label="Hora">
                <div role="listbox" aria-label="Hora">
                  {HORAS.map((h) => <button key={h} type="button" className={hora && h === hh ? 'marcada' : ''} onClick={() => elegirHora(h, mm)}>{h}</button>)}
                </div>
                <div role="listbox" aria-label="Minutos">
                  {MINUTOS.map((m) => <button key={m} type="button" className={hora && m === mm ? 'marcada' : ''} onClick={() => elegirHora(hh, m)}>{m}</button>)}
                </div>
              </div>
            )}
          </div>
          <div className="fecha-pie">
            <button type="button" onClick={() => { onCambio(''); setAbierto(false); }}>Borrar</button>
            {conHora ? (
              <span className="fecha-pie-derecha">
                {!fuera(hoy) && <button type="button" onClick={ahora}>Ahora</button>}
                <button type="button" className="fecha-listo" onClick={() => setAbierto(false)}>Listo</button>
              </span>
            ) : !fuera(hoy) && <button type="button" onClick={() => elegirDia(hoy)}>Hoy</button>}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
