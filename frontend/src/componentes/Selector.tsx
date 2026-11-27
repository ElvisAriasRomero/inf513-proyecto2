/** Lista desplegable propia (reemplaza al <select> nativo, que no se puede estilizar).
 *  Teclado: ↑ ↓ para moverse, Enter para elegir, Esc para cerrar. Con muchas opciones, un campo para filtrar.
 *  La lista se dibuja en <body> para que ningún modal ni tarjeta la recorte. */
import { Check, ChevronDown, Search } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

export interface OpcionSelector { valor: string | number; texto: string }

interface Props {
  opciones: OpcionSelector[];
  valor: string;
  onCambio: (valor: string) => void;
  ejemplo?: string;            // texto cuando no hay nada elegido
  id?: string;
  invalido?: boolean;
  deshabilitado?: boolean;
  compacto?: boolean;          // filtros del encabezado
  etiqueta?: string;           // aria-label cuando no hay <label>
  sinVacio?: boolean;          // no ofrecer la opción vacía (campo con valor fijo, ej. modalidad)
}

const CON_BUSCADOR = 8;   // a partir de cuántas opciones aparece el campo de búsqueda

export function Selector({ opciones, valor, onCambio, ejemplo = 'Seleccione...', id, invalido, deshabilitado,
  compacto, etiqueta, sinVacio }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [filtro, setFiltro] = useState('');
  const [activo, setActivo] = useState(0);
  const [posicion, setPosicion] = useState<CSSProperties>({});
  const boton = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);

  const elegida = opciones.find((o) => String(o.valor) === String(valor));
  const visibles = [
    ...(sinVacio ? [] : [{ valor: '', texto: ejemplo }]),
    ...opciones.filter((o) => o.texto.toLowerCase().includes(filtro.toLowerCase())),
  ];

  // Ubica la lista debajo del botón (o arriba si no cabe)
  useLayoutEffect(() => {
    if (!abierto || !boton.current) return;
    const caja = boton.current.getBoundingClientRect();
    const alto = Math.min(18 * 16, 48 + visibles.length * 40);
    const abajo = window.innerHeight - caja.bottom > alto + 12 || caja.top < alto;
    setPosicion({
      position: 'fixed', left: caja.left, width: Math.max(caja.width, 180),
      ...(abajo ? { top: caja.bottom + 6 } : { bottom: window.innerHeight - caja.top + 6 }),
    });
  }, [abierto, visibles.length]);

  // Cerrar al hacer clic fuera, al desplazar la página o al cambiar el tamaño
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (!boton.current?.contains(e.target as Node) && !lista.current?.contains(e.target as Node)) setAbierto(false);
    };
    const cerrar = (e: Event) => { if (!lista.current?.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener('mousedown', fuera);
    window.addEventListener('scroll', cerrar, true);
    window.addEventListener('resize', cerrar);
    return () => {
      document.removeEventListener('mousedown', fuera);
      window.removeEventListener('scroll', cerrar, true);
      window.removeEventListener('resize', cerrar);
    };
  }, [abierto]);

  useEffect(() => {
    lista.current?.querySelector<HTMLElement>(`[data-indice="${activo}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [activo]);

  const abrir = () => {
    if (deshabilitado) return;
    setFiltro('');
    setActivo(Math.max(0, visibles.findIndex((o) => String(o.valor) === String(valor))));
    setAbierto(true);
  };
  const elegir = (v: string | number) => {
    onCambio(String(v));
    setAbierto(false);
    boton.current?.focus();
  };

  const teclado = (e: React.KeyboardEvent) => {
    if (!abierto) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); abrir(); }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActivo((i) => Math.min(i + 1, visibles.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (visibles[activo]) elegir(visibles[activo].valor); }
    else if (e.key === 'Escape' || e.key === 'Tab') setAbierto(false);
  };

  return (
    <>
      <button ref={boton} type="button" id={id} role="combobox" aria-expanded={abierto} aria-haspopup="listbox"
              aria-label={etiqueta} aria-invalid={invalido || undefined} disabled={deshabilitado}
              className={`selector${compacto ? ' compacto' : ''}${invalido ? ' invalida' : ''}${abierto ? ' abierto' : ''}`}
              onClick={() => (abierto ? setAbierto(false) : abrir())} onKeyDown={teclado}>
        <span className={elegida ? 'selector-valor' : 'selector-vacio'}>{elegida?.texto ?? ejemplo}</span>
        <ChevronDown className="selector-flecha" />
      </button>

      {abierto && createPortal(
        <div ref={lista} className="selector-lista" style={posicion} role="listbox" onKeyDown={teclado}>
          {opciones.length >= CON_BUSCADOR && (
            <label className="selector-buscar">
              <Search />
              <input autoFocus value={filtro} placeholder="Filtrar"
                     onChange={(e) => { setFiltro(e.target.value); setActivo(0); }} />
            </label>
          )}
          <div className="selector-opciones">
            {visibles.length === (sinVacio ? 0 : 1) && filtro && <p className="selector-nada">Sin resultados</p>}
            {visibles.map((o, i) => {
              const marcada = String(o.valor) === String(valor) && o.valor !== '';
              return (
                <div key={`${o.valor}-${i}`} data-indice={i} role="option" aria-selected={marcada}
                     className={`selector-opcion${i === activo ? ' activa' : ''}${marcada ? ' marcada' : ''}${o.valor === '' ? ' vacia' : ''}`}
                     onMouseEnter={() => setActivo(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => elegir(o.valor)}>
                  <span>{o.texto}</span>
                  {marcada && <Check />}
                </div>
              );
            })}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
