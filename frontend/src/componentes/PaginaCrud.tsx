/** Listado genérico: buscador, filtros, tabla con paginación y acciones Ver / Editar / Eliminar.
 *  Los botones salen según la matriz de acceso (permisos "modulo.accion" del rol). */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, consulta, ErrorApi, listar } from '../api/cliente';
import type { Paginado, Registro } from '../api/tipos';
import { useAvisar } from '../contexto/avisos';
import { useSesion } from '../contexto/sesion';
import { BotonEditar, BotonEliminar, BotonVer, Buscador, Cargando, Confirmar, FiltroFechas, Modal, Paginacion } from './comunes';
import { Selector } from './Selector';
import { CamposFormulario, cuerpoCompleto, valoresIniciales, type DefCampo, type Valores } from './Formulario';

export interface DefColumna {
  titulo: string;
  valor: (r: Registro) => ReactNode;
  /** En el detalle (Ver) ocupa todo el ancho */
  ancho?: boolean;
}

export interface Modulo {
  /** Permisos de la matriz para cada acción; sin "crear"/"editar"/"eliminar" no se muestra el botón */
  permisos: { ver: string; crear?: string; editar?: string; eliminar?: string };
  ruta: string;                 // ruta de la API, ej. '/servicios'
  titulo: string;
  singular: string;
  descripcion?: string;
  columnas: DefColumna[];
  campos: DefCampo[];
  filtros?: DefCampo[];
  filtroFecha?: string;         // rótulo del filtro por fechas (?desde=&hasta=)
  columnasModal?: 1 | 2;
  textoEliminar?: string;
  /** Filas que se pueden eliminar (por defecto todas) */
  eliminable?: (r: Registro, puede: (p: string) => boolean) => boolean;
  ejemploBusqueda?: string;
  /** El backend busca con ?q= (si no, se filtra en el navegador sobre la página cargada) */
  busquedaServidor?: boolean;
  sinBusqueda?: boolean;
  /** Parámetros fijos del listado, ej. { todos: 1 } */
  extra?: Record<string, unknown>;
  accionesExtra?: (r: Registro, recargar: () => void) => ReactNode;
  rutaVer?: (r: Registro) => string;
  /** Editar en otra pantalla (ej. el cotizador) en vez del formulario modal */
  rutaEditar?: (r: Registro) => string;
  /** Filas que se pueden editar (por defecto todas) */
  editable?: (r: Registro, puede: (p: string) => boolean) => boolean;
  /** Texto de confirmación al eliminar una fila */
  confirmarEliminar?: (r: Registro) => string;
  rutaNuevo?: string;
  /** Vista previa a la derecha del formulario, del mismo alto que los campos (ej. la imagen o el video del material) */
  vistaPrevia?: (valores: Valores) => ReactNode;
  /** Contenido entre el encabezado y la tabla (ej. el resumen de accesos de la bitácora); la página pasa a desplazarse entera */
  antes?: ReactNode | ((datos: Paginado<Registro> | null) => ReactNode);
  /** Botones propios del módulo en el encabezado, junto a Registro (ej. "Buscar en redes") */
  herramientas?: (recargar: () => void) => ReactNode;
  /** A dónde ir después de guardar (ej. de vuelta al contrato); sin ruta, se queda y recarga la lista */
  trasGuardar?: (guardado: Registro, esNuevo: boolean) => string | undefined;
  /** Mensaje del botón de alta (por defecto "Registro") */
  textoNuevo?: string;
}

const verbo = (m: Modulo) => { const v = m.textoEliminar ?? 'eliminar'; return v.charAt(0).toUpperCase() + v.slice(1); };

export function PaginaCrud({ modulo }: { modulo: Modulo }) {
  const { puede } = useSesion();
  const avisar = useAvisar();
  const navegar = useNavigate();
  const [pagina, setPagina] = useState(1);
  const [busqueda, setBusqueda] = useState('');
  const [filtros, setFiltros] = useState<Valores>({});
  const [datos, setDatos] = useState<Paginado<Registro> | null>(null);
  const [error, setError] = useState('');
  const [viendo, setViendo] = useState<Registro | null>(null);
  const [editando, setEditando] = useState<Registro | 'nuevo' | null>(null);
  const [eliminando, setEliminando] = useState<Registro | null>(null);
  const p = modulo.permisos;
  // ?nuevo&campo=valor en la dirección abre el registro con esos campos ya llenos
  // (ej. "Subir material" desde una cotización: /panel/materiales?nuevo&cotizacion_id=3)
  const [parametros, setParametros] = useSearchParams();
  const [prefijados, setPrefijados] = useState<Valores>({});
  useEffect(() => {
    if (!parametros.has('nuevo')) return;
    if (p.crear && puede(p.crear)) {
      setPrefijados(Object.fromEntries([...parametros.entries()].filter(([k]) => k !== 'nuevo')));
      setEditando('nuevo');
    }
    setParametros({}, { replace: true });
  }, [parametros, setParametros, p.crear, puede]);

  const cargar = useCallback(() => {
    const q = modulo.busquedaServidor ? busqueda : '';
    listar<Registro>(modulo.ruta + consulta({ page: pagina, q, ...modulo.extra, ...filtros }))
      .then((d) => { setDatos(d); setError(''); })
      .catch((e: ErrorApi) => setError(e.message));
  }, [modulo, pagina, busqueda, filtros]);

  useEffect(() => {
    const espera = setTimeout(cargar, busqueda ? 300 : 0);
    return () => clearTimeout(espera);
  }, [cargar, busqueda]);

  // Sin búsqueda en el servidor: filtra lo cargado por cualquier texto visible
  const filas = datos && !modulo.busquedaServidor && busqueda
    ? datos.data.filter((r) => JSON.stringify(r).toLowerCase().includes(busqueda.toLowerCase()))
    : datos?.data ?? [];

  const eliminar = async () => {
    if (!eliminando) return;
    try {
      const r = await api.delete<{ message?: string } | undefined>(`${modulo.ruta}/${eliminando.id}`);
      avisar(r?.message ?? `${modulo.singular} eliminado.`);
      setEliminando(null);
      cargar();
    } catch (e) {
      avisar((e as ErrorApi).message, true);
    }
  };

  return (
    <section className={modulo.antes ? 'pagina-libre' : undefined}>
      <header className="encabezado-pagina">
        <div>
          <h1>{modulo.titulo}</h1>
          {modulo.descripcion && <p>{modulo.descripcion}</p>}
        </div>
        <div className="herramientas">
          {modulo.filtroFecha && (
            <FiltroFechas titulo={modulo.filtroFecha} desde={String(filtros.desde ?? '')} hasta={String(filtros.hasta ?? '')}
                          onCambio={(desde, hasta) => { setFiltros({ ...filtros, desde, hasta }); setPagina(1); }} />
          )}
          {(modulo.filtros ?? []).map((f) => (
            <FiltroSelect key={f.nombre} campo={f} valor={String(filtros[f.nombre] ?? '')}
                          onCambio={(v) => { setFiltros({ ...filtros, [f.nombre]: v }); setPagina(1); }} />
          ))}
          {!modulo.sinBusqueda && (
            <Buscador valor={busqueda} ejemplo={modulo.ejemploBusqueda} onCambio={(v) => { setBusqueda(v); setPagina(1); }} />
          )}
          {modulo.herramientas?.(cargar)}
          {p.crear && puede(p.crear) && (
            <button type="button" className="btn btn-registro"
                    onClick={() => (modulo.rutaNuevo ? navegar(modulo.rutaNuevo) : setEditando('nuevo'))}>
              {modulo.textoNuevo ?? 'Registro'}
            </button>
          )}
        </div>
      </header>

      {typeof modulo.antes === 'function' ? modulo.antes(datos) : modulo.antes}
      {error && <div className="alerta">{error}</div>}
      {!datos && !error && <Cargando />}
      {datos && (
        <>
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  {modulo.columnas.map((c) => <th key={c.titulo}>{c.titulo}</th>)}
                  <th className="col-acciones">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filas.length === 0 && (
                  <tr><td colSpan={modulo.columnas.length + 1} className="tabla-vacia">No hay registros.</td></tr>
                )}
                {filas.map((r, i) => (
                  <tr key={String(r.id ?? i)}>
                    {modulo.columnas.map((c) => <td key={c.titulo} data-titulo={c.titulo}>{c.valor(r) ?? '—'}</td>)}
                    <td className="col-acciones">
                      <div className="acciones">
                        <BotonVer onClick={() => (modulo.rutaVer ? navegar(modulo.rutaVer(r)) : setViendo(r))} />
                        {modulo.accionesExtra?.(r, cargar)}
                        {p.editar && puede(p.editar) && (modulo.campos.length > 0 || modulo.rutaEditar) && (modulo.editable?.(r, puede) ?? true) && (
                          <BotonEditar onClick={() => (modulo.rutaEditar ? navegar(modulo.rutaEditar(r)) : setEditando(r))} />
                        )}
                        {p.eliminar && puede(p.eliminar) && (modulo.eliminable?.(r, puede) ?? true) && <BotonEliminar onClick={() => setEliminando(r)} titulo={verbo(modulo)} />}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Paginacion pagina={pagina} total={datos.total} porPagina={datos.per_page} onCambio={setPagina} />
        </>
      )}

      {viendo && (
        <Modal titulo={`Detalle de ${modulo.singular.toLowerCase()}`} onCerrar={() => setViendo(null)} ancho={modulo.vistaPrevia ? '56rem' : '40rem'}>
          {(() => {
            const datos = (
              <dl className="detalles">
                {[...modulo.columnas.filter((c) => !c.ancho), ...modulo.columnas.filter((c) => c.ancho)].map((c) => (
                  <div key={c.titulo} style={c.ancho ? { gridColumn: '1 / -1' } : undefined}><dt>{c.titulo}</dt><dd>{c.valor(viendo) ?? '—'}</dd></div>
                ))}
              </dl>
            );
            // Con vista previa (ej. el material): los datos a la izquierda y la imagen o el video a la derecha
            return modulo.vistaPrevia ? (
              <div className="formulario-con-vista detalle-con-vista">
                {datos}
                <aside className="vista-lateral" aria-label="Vista previa">{modulo.vistaPrevia(viendo as Valores)}</aside>
              </div>
            ) : datos;
          })()}
        </Modal>
      )}

      {editando && (
        <Modal titulo={editando === 'nuevo' ? `Registrar ${modulo.singular.toLowerCase()}` : `Editar ${modulo.singular.toLowerCase()}`}
               onCerrar={() => { setEditando(null); setPrefijados({}); }} ancho={modulo.vistaPrevia ? '58rem' : modulo.columnasModal === 2 ? '46rem' : '34rem'}>
          <div className={modulo.columnasModal === 2 ? 'modal-dos-columnas' : undefined}>
            <EditorRegistro modulo={modulo} registro={editando === 'nuevo' ? null : editando} prefijados={editando === 'nuevo' ? prefijados : undefined}
                            onListo={(guardado) => {
                              const ruta = guardado && modulo.trasGuardar?.(guardado, editando === 'nuevo');
                              setEditando(null); setPrefijados({});
                              if (ruta) navegar(ruta); else cargar();
                            }} />
          </div>
        </Modal>
      )}

      {eliminando && (
        <Confirmar texto={modulo.confirmarEliminar?.(eliminando) ?? `¿Seguro que desea ${modulo.textoEliminar ?? 'eliminar'} este registro de ${modulo.singular.toLowerCase()}?`}
                   accion={verbo(modulo)} onSi={eliminar} onNo={() => setEliminando(null)} />
      )}
    </section>
  );
}

function FiltroSelect({ campo, valor, onCambio }: { campo: DefCampo; valor: string; onCambio: (v: string) => void }) {
  const [opciones, setOpciones] = useState(Array.isArray(campo.opciones) ? campo.opciones : []);
  useEffect(() => {
    if (typeof campo.opciones === 'function') campo.opciones().then(setOpciones).catch(() => undefined);
  }, [campo]);
  return <Selector compacto opciones={opciones} valor={valor} onCambio={onCambio} ejemplo={`${campo.etiqueta}: todos`} etiqueta={campo.etiqueta} />;
}

/** Formulario de alta / edición (en el modal). Laravel valida todo el registro: se envían todos los campos. */
export function EditorRegistro({ modulo, registro, onListo, prefijados }: {
  modulo: Modulo; registro: Registro | null; onListo: (guardado?: Registro) => void; prefijados?: Valores;
}) {
  const avisar = useAvisar();
  const [valores, setValores] = useState<Valores>(() => ({ ...valoresIniciales(modulo.campos, registro), ...prefijados }));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    try {
      const cuerpo = cuerpoCompleto(modulo.campos, valores);
      let guardado: Registro | undefined;
      if (registro && cuerpo instanceof FormData) {
        // PHP no lee archivos en un PUT: se envía como POST con _method=PUT (Laravel lo trata como PUT)
        cuerpo.append('_method', 'PUT');
        guardado = await api.post<Registro>(`${modulo.ruta}/${registro.id}`, cuerpo);
      } else if (registro) guardado = await api.put<Registro>(`${modulo.ruta}/${registro.id}`, cuerpo);
      else guardado = await api.post<Registro>(modulo.ruta, cuerpo);
      avisar(`${modulo.singular} ${registro ? 'actualizado' : 'registrado'}.`);
      onListo(guardado);
    } catch (err) {
      const e2 = err as ErrorApi;
      setErrores(e2.campos);
      setError(e2.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form className="formulario" onSubmit={guardar} noValidate>
      {error && <div className="alerta">{error}</div>}
      {(() => {
        const campos = (
          <CamposFormulario campos={modulo.campos} valores={valores} errores={errores} registro={registro}
                            onCambio={(n, v) => { setValores((x) => ({ ...x, [n]: v })); setErrores((x) => ({ ...x, [n]: '' })); }} />
        );
        return modulo.vistaPrevia ? (
          <div className="formulario-con-vista">
            {campos}
            <aside className="vista-lateral" aria-label="Vista previa">{modulo.vistaPrevia(valores)}</aside>
          </div>
        ) : campos;
      })()}
      <div className="pie-formulario">
        <button type="submit" className="btn btn-guardar" disabled={guardando}>
          {guardando && <span className="giro" />}Guardar
        </button>
      </div>
    </form>
  );
}
