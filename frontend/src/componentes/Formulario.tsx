/** Formulario genérico a partir de una lista de campos. Cada campo muestra un dato de ejemplo. */
import { Eye, EyeOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SelectorFecha } from './SelectorFecha';
import { Selector } from './Selector';

export interface Opcion { valor: string | number; texto: string }

export interface DefCampo {
  nombre: string;
  etiqueta: string;
  tipo?: 'text' | 'email' | 'tel' | 'number' | 'url' | 'password' | 'date' | 'time' | 'fechahora' | 'textarea'
       | 'select' | 'multiple' | 'casilla' | 'imagen' | 'video' | 'oculto';
  ejemplo?: string;
  opciones?: Opcion[] | (() => Promise<Opcion[]>);
  requerido?: boolean;
  ancho?: boolean;
  ayuda?: string;
  min?: number;
  max?: number;
  /** Paso de los números: '0.01' para montos con centavos (por defecto, enteros) */
  paso?: string;
  soloAlCrear?: boolean;
  /** Valor inicial al crear */
  inicial?: unknown;
  /** El campo solo se muestra (y se envía) si esto devuelve true con los valores actuales del formulario */
  mostrarSi?: (valores: Valores) => boolean;
  /** Tipos de archivo permitidos (input accept), ej. 'image/*,video/mp4' */
  acepta?: string;
  /** Imagen sin vista previa encima del campo (el módulo la muestra en su vistaPrevia, a la derecha) */
  sinVista?: boolean;
  /** Opciones que dependen de otro campo (ej. las publicaciones según el material elegido) */
  segun?: { campo: string; cargar: (valor: unknown) => Promise<Opcion[]> };
  /** Convierte el valor que llega de la API al formato del campo (ej. [{tipo, red}] -> ['tipo@red']) */
  entrada?: (valor: unknown) => unknown;
}

/** Campos que se suben como archivo (imagen o video). */
const esArchivo = (c: DefCampo) => c.tipo === 'imagen' || c.tipo === 'video';

export type Valores = Record<string, unknown>;

/** Valor de la API → valor del input (fechas con hora en hora local, horas sin segundos). */
export function aEntrada(campo: DefCampo, valor: unknown): unknown {
  if (valor === null || valor === undefined) return campo.tipo === 'casilla' ? false : campo.tipo === 'multiple' ? [] : '';
  if (campo.tipo === 'fechahora' && typeof valor === 'string') {
    const d = new Date(valor);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  if (campo.tipo === 'time' && typeof valor === 'string') return valor.slice(0, 5);
  return valor;
}

/** Valor del input → valor para la API. */
export function aApi(campo: DefCampo, valor: unknown): unknown {
  if (campo.tipo === 'fechahora') return valor ? String(valor).replace('T', ' ') : null;
  if (campo.tipo === 'number') return valor === '' ? null : Number(valor);
  if (campo.tipo === 'select' && valor === '') return null;
  if ((campo.tipo === 'date' || campo.tipo === 'url' || campo.tipo === 'textarea') && valor === '') return null;
  return valor;
}

export function valoresIniciales(campos: DefCampo[], registro?: Valores | null): Valores {
  return Object.fromEntries(campos.map((c) => [
    c.nombre,
    esArchivo(c) ? null : aEntrada(c, registro ? (c.entrada ? c.entrada(registro[c.nombre]) : registro[c.nombre]) : c.inicial),
  ]));
}

function useOpciones(opciones: DefCampo['opciones'], segun?: DefCampo['segun'], dependeDe?: unknown) {
  const [lista, setLista] = useState<Opcion[]>(Array.isArray(opciones) ? opciones : []);
  useEffect(() => {
    if (segun) {
      if (dependeDe === '' || dependeDe === null || dependeDe === undefined) setLista([]);
      else segun.cargar(dependeDe).then(setLista).catch(() => setLista([]));
    } else if (typeof opciones === 'function') opciones().then(setLista).catch(() => setLista([]));
  }, [opciones, segun, dependeDe]);
  return lista;
}

/** Contraseña con botón para mostrarla u ocultarla. */
function CampoClave({ clase, ejemplo, valor, onCambio, comun }: {
  clase: string; ejemplo?: string; valor: string; onCambio: (v: unknown) => void; comun: Record<string, unknown>;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="entrada-con-boton">
      <input type={visible ? 'text' : 'password'} className={clase} placeholder={ejemplo} value={valor}
             autoComplete={String(comun.name) === 'password' ? 'current-password' : 'new-password'}
             onChange={(e) => onCambio(e.target.value)} {...comun} />
      <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              title={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
        {visible ? <EyeOff /> : <Eye />}
      </button>
    </div>
  );
}

function Campo({ campo, valor, error, onCambio, imagenActual, dependeDe }:
  { campo: DefCampo; valor: unknown; error?: string; onCambio: (v: unknown) => void; imagenActual?: string | null; dependeDe?: unknown }) {
  const opciones = useOpciones(campo.opciones, campo.segun, dependeDe);
  const id = `campo-${campo.nombre}`;
  const clase = `entrada${error ? ' invalida' : ''}`;
  const ejemplo = campo.ejemplo || undefined;
  const comun = { id, name: campo.nombre, required: campo.requerido, 'aria-invalid': !!error };

  if (campo.tipo === 'casilla') {
    return (
      <div className={`campo${campo.ancho ? ' ancho' : ''}`}>
        <label className="casilla">
          <input type="checkbox" checked={!!valor} onChange={(e) => onCambio(e.target.checked)} {...comun} />
          {campo.etiqueta}
        </label>
        {campo.ayuda && <span className="ayuda">{campo.ayuda}</span>}
        {error && <span className="error">{error}</span>}
      </div>
    );
  }

  let control;
  if (campo.tipo === 'textarea') {
    control = <textarea className={clase} placeholder={ejemplo} value={String(valor ?? '')}
                        onChange={(e) => onCambio(e.target.value)} {...comun} />;
  } else if (campo.tipo === 'select') {
    control = (
      <Selector id={id} opciones={opciones} valor={String(valor ?? '')} onCambio={onCambio} ejemplo={ejemplo}
                invalido={!!error} />
    );
  } else if (campo.tipo === 'multiple') {
    const elegidos = (valor as (string | number)[]) ?? [];
    control = (
      <div className="lista-casillas">
        {opciones.length === 0 && <span className="ayuda">Sin opciones disponibles.</span>}
        {opciones.map((o) => (
          <label key={o.valor} className="casilla">
            <input type="checkbox" checked={elegidos.map(String).includes(String(o.valor))}
                   onChange={(e) => onCambio(e.target.checked ? [...elegidos, o.valor]
                     : elegidos.filter((x) => String(x) !== String(o.valor)))} />
            {o.texto}
          </label>
        ))}
      </div>
    );
  } else if (campo.tipo === 'imagen') {
    control = (
      <>
        {!campo.sinVista && imagenActual && !valor && <img src={imagenActual} alt="Imagen actual" className="vista-previa" />}
        {!campo.sinVista && valor instanceof File && valor.type.startsWith('image/') && <img src={URL.createObjectURL(valor)} alt="Vista previa" className="vista-previa" />}
        {valor instanceof File && <span className="ayuda">{valor.name} · {(valor.size / 1048576).toFixed(1)} MB</span>}
        <input type="file" accept={campo.acepta ?? 'image/jpeg,image/png,image/webp'} className={clase}
               onChange={(e) => onCambio(e.target.files?.[0] ?? null)} id={id} name={campo.nombre} />
      </>
    );
  } else if (campo.tipo === 'video') {
    control = (
      <input type="file" accept="video/mp4,video/webm" className={clase}
             onChange={(e) => onCambio(e.target.files?.[0] ?? null)} id={id} name={campo.nombre} />
    );
  } else if (campo.tipo === 'date' || campo.tipo === 'fechahora') {
    control = <SelectorFecha id={id} valor={String(valor ?? '')} onCambio={onCambio} conHora={campo.tipo === 'fechahora'}
                             ejemplo={campo.ejemplo} invalido={!!error} />;
  } else if (campo.tipo === 'password') {
    control = <CampoClave clase={clase} ejemplo={ejemplo} valor={String(valor ?? '')} onCambio={onCambio} comun={comun} />;
  } else {
    const tipo = campo.tipo ?? 'text';
    control = <input type={tipo} className={clase} placeholder={ejemplo} value={String(valor ?? '')}
                     min={campo.min} max={campo.max} step={campo.paso} onChange={(e) => onCambio(e.target.value)} {...comun} />;
  }

  return (
    <div className={`campo${campo.ancho || campo.tipo === 'textarea' || campo.tipo === 'multiple' ? ' ancho' : ''}`}>
      <label htmlFor={id}>{campo.etiqueta}</label>
      {control}
      {campo.ayuda && <span className="ayuda">{campo.ayuda}</span>}
      {error && <span className="error">{error}</span>}
    </div>
  );
}

export function CamposFormulario({ campos, valores, errores, onCambio, registro }: {
  campos: DefCampo[]; valores: Valores; errores: Record<string, string>;
  onCambio: (nombre: string, valor: unknown) => void; registro?: Valores | null;
}) {
  return (
    <div className="rejilla">
      {campos.filter((c) => !(c.soloAlCrear && registro) && c.tipo !== 'oculto' && (!c.mostrarSi || c.mostrarSi(valores))).map((c) => (
        <Campo key={c.nombre} campo={c} valor={valores[c.nombre]} error={errores[c.nombre]}
               onCambio={(v) => onCambio(c.nombre, v)} dependeDe={c.segun ? valores[c.segun.campo] : undefined}
               imagenActual={esArchivo(c) ? (registro?.[c.nombre] as string | null) : undefined} />
      ))}
    </div>
  );
}

/** Cuerpo para la API con todos los campos visibles (Laravel valida el registro completo en PUT).
 *  La contraseña vacía al editar no se envía: así se conserva la actual. */
export function cuerpoCompleto(campos: DefCampo[], valores: Valores): Valores | FormData {
  const cuerpo: Valores = {};
  for (const c of campos) {
    if (c.tipo === 'oculto') continue;
    if (c.mostrarSi && !c.mostrarSi(valores)) continue;
    if (c.tipo === 'password' && !valores[c.nombre]) continue;
    if (esArchivo(c)) { if (valores[c.nombre] instanceof File) cuerpo[c.nombre] = valores[c.nombre]; continue; }
    cuerpo[c.nombre] = aApi(c, valores[c.nombre]);
  }
  // Con un archivo se envía como formulario (multipart); si no, como JSON
  if (!Object.values(cuerpo).some((v) => v instanceof File)) return cuerpo;
  const datos = new FormData();
  for (const [k, v] of Object.entries(cuerpo)) {
    if (v === null || v === undefined) continue;
    datos.append(k, v instanceof File ? v : typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
  }
  return datos;
}
