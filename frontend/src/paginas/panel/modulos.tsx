/** Configuración de cada módulo del panel: columnas de la tabla, campos del formulario y permisos de la matriz. */
import { BarChart3, Check, CheckCheck, Flag, ImageIcon, QrCode, Radar, RefreshCw, Search, Send, Ban, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ErrorApi, listarTodo, recurso } from '../../api/cliente';
import type { Pago, Registro } from '../../api/tipos';
import { bs, esContrato, Estado, fecha, fechaHora, hora, Modal, rutaCotizacion } from '../../componentes/comunes';
import { CamposFormulario, cuerpoCompleto, type DefCampo, type Opcion, type Valores } from '../../componentes/Formulario';
import type { Modulo } from '../../componentes/PaginaCrud';
import { useAvisar } from '../../contexto/avisos';
import { useSesion } from '../../contexto/sesion';

const s = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v));
const persona = (u: unknown) => { const x = u as { nombres?: string; apellidos?: string } | null; return x ? `${x.nombres} ${x.apellidos}` : '—'; };
const texto = (opciones: Opcion[], valor: unknown) => opciones.find((o) => String(o.valor) === String(valor))?.texto ?? s(valor);
const ACTIVO: DefCampo = { nombre: 'estado', etiqueta: 'Activo', tipo: 'casilla', inicial: true, ancho: true };

// Opciones de los selects
const opcionesRoles = () => listarTodo<Registro>('/roles').then((l) => l.map((r) => ({ valor: r.id as number, texto: String(r.nombre) })));
/** Contratos que ya pagaron (pago único o primera cuota): solo a esos se les puede subir material. */
const opcionesCotizacionesAprobadas = () => listarTodo<Registro>('/cotizaciones?habilitadas=1')
  .then((l) => l.map((c) => ({ valor: c.id as number, texto: `Contrato #${c.id} · ${persona(c.cliente)} · ${bs(String(c.total))} Bs` })));
const opcionesMaterialAprobado = () => listarTodo<Registro>('/materiales?estado=aprobado')
  .then((l) => l.map((m) => ({ valor: m.id as number, texto: `${m.titulo} (contrato #${m.cotizacion_id})` })));
/** Publicaciones que faltan programar de la cotización del material elegido. */
const opcionesPublicaciones = (material: unknown) => api.get<Registro[]>(`/materiales/${material}/publicaciones`)
  .then((l) => l.filter((p) => Number(p.pendientes) > 0)
    .map((p) => ({ valor: String(p.clave), texto: `${p.texto} · ${p.servicio} (${p.programadas} de ${p.total} programadas)` })));
/** Publicaciones que puede incluir un servicio: tipo@red (las mismas que acepta el backend). */
export const PIEZAS: Opcion[] = [
  ['spot@TV', 'Spot en TV abierta'], ['mencion@TV', 'Mención en TV abierta'], ['en_vivo@TV', 'En vivo en TV abierta'],
  ['en_vivo@Facebook', 'En vivo en Facebook'], ['en_vivo@YouTube', 'En vivo en YouTube'], ['post@Facebook', 'Post en Facebook'],
  ['post@Instagram', 'Post en Instagram'], ['historia@Instagram', 'Historia en Instagram'], ['historia@Facebook', 'Historia en Facebook'],
  ['reel@Instagram', 'Reel en Instagram'], ['reel@TikTok', 'Reel en TikTok'], ['reel@Facebook', 'Reel en Facebook'], ['reel@YouTube', 'Short en YouTube'],
].map(([valor, texto]) => ({ valor, texto }));
const piezasTexto = (v: unknown) => ((v as { tipo: string; red: string }[] | null) ?? [])
  .map((p) => texto(PIEZAS, `${p.tipo}@${p.red}`)).join(' · ');

export const REDES: Opcion[] = ['TV', 'Facebook', 'Instagram', 'TikTok', 'YouTube'].map((r) => ({ valor: r, texto: r === 'TV' ? 'TV abierta' : r }));
export const TIPOS_PAUTA: Opcion[] = [
  { valor: 'spot', texto: 'Spot de TV' }, { valor: 'mencion', texto: 'Mención en vivo' }, { valor: 'post', texto: 'Post' },
  { valor: 'historia', texto: 'Historia' }, { valor: 'reel', texto: 'Reel / video corto' }, { valor: 'en_vivo', texto: 'Transmisión en vivo' },
];
const METODOS_PAGO: Opcion[] = [{ valor: 'qr', texto: 'QR (PagoFácil)' }, { valor: 'efectivo', texto: 'Efectivo' }];

/** Botón de acción con ícono, del mismo estilo que Ver / Editar / Eliminar. */
export function BotonAccion({ titulo, icono: Icono, onClick, clase = 'btn-ver' }: { titulo: string; icono: ComponentType; onClick: () => void; clase?: string }) {
  return <button type="button" className={`btn btn-icono ${clase}`} title={titulo} aria-label={titulo} onClick={onClick}><Icono /></button>;
}

/** Acción que abre un modal con un formulario corto (validar material, publicar pauta, confirmar pago...). */
function AccionConFormulario({ titulo, icono: Icono, clase, campos, ruta, exito, recargar, ayuda, conTexto, textoBoton, despues }: {
  titulo: string; icono: ComponentType; clase?: string; campos: DefCampo[]; ruta: string; exito: string; recargar: () => void; ayuda?: ReactNode;
  conTexto?: boolean;   // botón con texto en vez de solo el ícono
  textoBoton?: string;  // texto del botón de enviar (por defecto, el título)
  despues?: (valores: Valores) => void;   // tras guardar con éxito (ej. volver al contrato)
}) {
  const avisar = useAvisar();
  const [abierto, setAbierto] = useState(false);
  const [valores, setValores] = useState<Valores>({});
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    try {
      await api.post(ruta, cuerpoCompleto(campos, valores));
      avisar(exito);
      setAbierto(false);
      if (despues) despues(valores); else recargar();
    } catch (err) {
      setErrores((err as ErrorApi).campos);
      avisar((err as ErrorApi).message, true);
    } finally { setOcupado(false); }
  };
  return (
    <>
      {(() => {
        const abrir = () => { setValores(Object.fromEntries(campos.map((c) => [c.nombre, c.inicial ?? '']))); setErrores({}); setAbierto(true); };
        return conTexto
          ? <button type="button" className="btn btn-registro btn-chico" onClick={abrir}><Icono /> {titulo}</button>
          : <BotonAccion titulo={titulo} icono={Icono} clase={clase} onClick={abrir} />;
      })()}
      {abierto && (
        <Modal titulo={titulo} onCerrar={() => setAbierto(false)} ancho="30rem">
          <form className="formulario" onSubmit={enviar} noValidate>
            {ayuda}
            <CamposFormulario campos={campos} valores={valores} errores={errores} onCambio={(n, v) => setValores((x) => ({ ...x, [n]: v }))} />
            <div className="pie-formulario">
              <button type="submit" className="btn btn-guardar" disabled={ocupado}>{ocupado && <span className="giro" />}{textoBoton ?? titulo}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/** Acción de un clic con confirmación implícita (cancelar pauta, anular pago, verificar QR). */
function AccionDirecta({ titulo, icono, clase, ruta, exito, recargar }: {
  titulo: string; icono: ComponentType; clase?: string; ruta: string; exito: string; recargar: () => void;
}) {
  const avisar = useAvisar();
  return (
    <BotonAccion titulo={titulo} icono={icono} clase={clase} onClick={async () => {
      try { await api.post(ruta); avisar(exito); recargar(); } catch (e) { avisar((e as ErrorApi).message, true); }
    }} />
  );
}

// --------------------------------------------------------------------------- catálogo
export const servicios: Modulo = {
  permisos: { ver: 'servicios.editar', crear: 'servicios.crear', editar: 'servicios.editar', eliminar: 'servicios.eliminar' },
  ruta: '/servicios', extra: { todos: 1 }, titulo: 'Servicios', singular: 'Servicio', ejemploBusqueda: 'Spot',
  descripcion: 'Espacios publicitarios que se ofrecen en la página pública y en las cotizaciones.',
  columnas: [
    { titulo: 'Servicio', valor: (r) => <strong>{s(r.nombre)}</strong> },
    { titulo: 'Precio', valor: (r) => `${bs(String(r.precio))} Bs` },
    { titulo: 'Incluye (por unidad)', valor: (r) => piezasTexto(r.piezas) || '—' },
    { titulo: 'Estado', valor: (r) => <Estado valor={!!r.estado} /> },
    { titulo: 'Descripción', valor: (r) => s(r.descripcion), ancho: true },
  ],
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', ejemplo: 'Spot de TV 30 s', requerido: true, ancho: true },
    { nombre: 'precio', etiqueta: 'Precio (Bs)', tipo: 'number', ejemplo: '350', paso: '0.001', min: 0, requerido: true },
    { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'textarea', ejemplo: 'Spot en la tanda publicitaria de la noche' },
    { nombre: 'piezas', etiqueta: 'Qué se publica por cada unidad vendida', tipo: 'multiple', opciones: PIEZAS, requerido: true,
      entrada: (v) => ((v as { tipo: string; red: string }[] | null) ?? []).map((p) => `${p.tipo}@${p.red}`),
      ayuda: 'Al programar las pautas de una cotización, se pide una pauta por cada una de estas publicaciones.' },
    ACTIVO,
  ],
};

export const cuentas: Modulo = {
  permisos: { ver: 'cuentas.ver', crear: 'cuentas.crear', editar: 'cuentas.editar', eliminar: 'cuentas.eliminar' },
  ruta: '/cuentas', titulo: 'Cuentas de redes', singular: 'Cuenta', ejemploBusqueda: 'Instagram',
  descripcion: 'La señal de TV y las redes del canal donde se programan las pautas.',
  columnas: [
    { titulo: 'Red', valor: (r) => texto(REDES, r.red_social) },
    { titulo: 'Cuenta', valor: (r) => <strong>{s(r.nombre_cuenta)}</strong> },
    { titulo: 'Seguidores', valor: (r) => Number(r.seguidores).toLocaleString('es-BO') },
    { titulo: 'Enlace', valor: (r) => <a className="enlace" href={String(r.url)} target="_blank" rel="noreferrer">{s(r.url)}</a> },
    { titulo: 'Estado', valor: (r) => <Estado valor={!!r.estado} /> },
  ],
  campos: [
    { nombre: 'red_social', etiqueta: 'Red', tipo: 'select', opciones: REDES, requerido: true },
    { nombre: 'nombre_cuenta', etiqueta: 'Nombre de la cuenta', ejemplo: 'canal11tvuuagrm', requerido: true },
    { nombre: 'url', etiqueta: 'Enlace', tipo: 'url', ejemplo: 'https://www.instagram.com/canal11tvuuagrm', requerido: true, ancho: true },
    { nombre: 'seguidores', etiqueta: 'Seguidores', tipo: 'number', ejemplo: '27000', min: 0, requerido: true, inicial: 0 },
    ACTIVO,
  ],
};

// --------------------------------------------------------------------------- publicidad
export const ESTADOS_COTIZACION: Opcion[] = [
  { valor: 'pendiente', texto: 'Pendiente' }, { valor: 'aprobada', texto: 'Aprobada' }, { valor: 'pagada', texto: 'Pagada' }, { valor: 'rechazada', texto: 'Rechazada' },
];

export const cotizaciones: Modulo = {
  permisos: { ver: 'cotizaciones.ver', crear: 'cotizaciones.crear', editar: 'cotizaciones.editar', eliminar: 'cotizaciones.eliminar' },
  ruta: '/cotizaciones', titulo: 'Cotizaciones', singular: 'Cotización', ejemploBusqueda: 'Pérez', textoNuevo: 'Nueva cotización',
  descripcion: 'Propuestas y contratos. Al aprobarse, la cotización pasa a ser un contrato: ábrala para cobrar, subir el material y programar.',
  filtros: [{ nombre: 'estado', etiqueta: 'Estado', opciones: ESTADOS_COTIZACION }],
  rutaVer: (r) => rutaCotizacion(r), rutaNuevo: '/panel/cotizaciones/nueva',
  // Editar solo mientras no está aprobada; eliminar siempre, en cascada (avisando qué se borra)
  rutaEditar: (r) => `/panel/cotizaciones/${r.id}/editar`,
  editable: (r) => !esContrato(r.estado),
  // Un contrato (con pagos y pautas) solo lo borra el canal; el cliente borra sus cotizaciones sin aprobar
  eliminable: (r, puede) => !esContrato(r.estado) || puede('cotizaciones.aprobar'),
  confirmarEliminar: (r) => (esContrato(r.estado)
    ? `¿Eliminar el Contrato #${r.id}? Se borran también sus cuotas, pagos, material, pautas y métricas. No se puede deshacer.`
    : `¿Eliminar la Cotización #${r.id}? No se puede deshacer.`),
  columnas: [
    { titulo: 'N°', valor: (r) => <strong>#{s(r.id)}</strong> },
    { titulo: 'Cliente', valor: (r) => persona(r.cliente) },
    { titulo: 'Fecha', valor: (r) => fecha(r.fecha as string) },
    { titulo: 'Total', valor: (r) => `${bs(String(r.total))} Bs` },
    { titulo: 'Pago', valor: (r) => (r.tipo_pago === 'contado' ? 'Pago único' : `${r.nro_cuotas} cuotas`) },
    { titulo: 'Estado', valor: (r) => <Estado valor={String(r.estado)} /> },
  ],
  campos: [],
};

/** Vista previa: el archivo recién elegido (aún no subido) o, al editar, el material actual si está en el servidor. */
function VistaMaterial({ archivo, actual, tipo }: { archivo: unknown; actual: unknown; tipo: unknown }) {
  const nuevo = useMemo(() => (archivo instanceof File ? URL.createObjectURL(archivo) : null), [archivo]);
  useEffect(() => () => { if (nuevo) URL.revokeObjectURL(nuevo); }, [nuevo]);
  // Se muestran los archivos subidos y los enlaces directos a una imagen o video; los de Drive u otras páginas no se pueden incrustar
  const enlace = typeof actual === 'string' ? actual : '';
  const guardado = enlace.startsWith('/storage/') || /^https?:\/\/.+\.(jpe?g|png|webp|gif|mp4|webm)(\?.*)?$/i.test(enlace) ? recurso(enlace) : null;
  const url = nuevo ?? guardado;
  const esVideo = nuevo ? (archivo as File).type.startsWith('video/') : tipo === 'video' || /\.(mp4|webm)(\?.*)?$/i.test(enlace);
  if (!url) {
    return enlace
      ? <div className="vista-imagen vacia"><ImageIcon /><span>Este material es un enlace externo: ábralo con «Abrir».</span></div>
      : <div className="vista-imagen vacia"><ImageIcon /><span>La imagen o el video elegido se verá aquí</span></div>;
  }
  return esVideo
    ? <video className="vista-imagen vista-video" src={url} controls muted />
    : <img className="vista-imagen" src={url} alt="Vista previa del material" />;
}

function ValidarMaterial({ r, recargar }: { r: Registro; recargar: () => void }) {
  const { puede } = useSesion();
  const navegar = useNavigate();
  if (!puede('materiales.validar') || r.estado !== 'pendiente') return null;
  return (
    <AccionConFormulario titulo="Validar material" icono={CheckCheck} clase="btn-editar" ruta={`/materiales/${r.id}/validar`}
                         exito="Material validado." recargar={recargar}
                         // Aprobado: de vuelta al contrato, donde ya se pueden programar sus publicaciones
                         despues={(v) => (v.estado === 'aprobado' ? navegar(`/panel/contratos/${r.cotizacion_id}`) : recargar())}
                         ayuda={<p><a className="enlace" href={recurso(r.archivo)} target="_blank" rel="noreferrer">Abrir el archivo</a> antes de decidir.</p>}
                         campos={[
                           { nombre: 'estado', etiqueta: 'Decisión', tipo: 'select', requerido: true, ancho: true,
                             opciones: [{ valor: 'aprobado', texto: 'Aprobar' }, { valor: 'rechazado', texto: 'Rechazar' }] },
                           { nombre: 'observacion', etiqueta: 'Observación', tipo: 'textarea', ejemplo: 'El logo se ve pixelado' },
                         ]} />
  );
}

export const materiales: Modulo = {
  permisos: { ver: 'materiales.ver', crear: 'materiales.crear', editar: 'materiales.crear', eliminar: 'materiales.crear' },
  ruta: '/materiales', titulo: 'Material publicitario', singular: 'Material', ejemploBusqueda: 'Banner',
  descripcion: 'Imagen o video que se publicará. El canal lo revisa antes de programar la pauta.',
  filtros: [{ nombre: 'estado', etiqueta: 'Estado', opciones: [
    { valor: 'pendiente', texto: 'Pendiente' }, { valor: 'aprobado', texto: 'Aprobado' }, { valor: 'rechazado', texto: 'Rechazado' }] }],
  columnas: [
    { titulo: 'Título', valor: (r) => <strong>{s(r.titulo)}</strong> },
    { titulo: 'Contrato', valor: (r) => `#${r.cotizacion_id}` },
    { titulo: 'Tipo', valor: (r) => (r.tipo === 'video' ? 'Video' : 'Imagen') },
    { titulo: 'Archivo', valor: (r) => <a className="enlace" href={recurso(r.archivo)} target="_blank" rel="noreferrer">Abrir</a> },
    { titulo: 'Estado', valor: (r) => <Estado valor={String(r.estado)} /> },
    { titulo: 'Observación', valor: (r) => s(r.observacion), ancho: true },
  ],
  accionesExtra: (r, recargar) => <ValidarMaterial r={r} recargar={recargar} />,
  vistaPrevia: (v) => <VistaMaterial archivo={v.subir} actual={v.archivo} tipo={v.tipo} />,
  campos: [
    { nombre: 'cotizacion_id', etiqueta: 'Contrato', tipo: 'select', opciones: opcionesCotizacionesAprobadas, requerido: true, ancho: true },
    { nombre: 'titulo', etiqueta: 'Título', ejemplo: 'Banner feria universitaria', requerido: true, ancho: true },
    { nombre: 'subir', etiqueta: 'Archivo desde su dispositivo', tipo: 'imagen', ancho: true, sinVista: true,
      acepta: 'image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime',
      ayuda: 'Imagen (JPG, PNG, WEBP) o video (MP4, WEBM, MOV), hasta 50 MB. Al editar, déjelo vacío para conservar el actual.' },
    { nombre: 'archivo', etiqueta: 'O un enlace (Drive, Dropbox...)', tipo: 'url', ejemplo: 'https://drive.google.com/...', ancho: true,
      ayuda: 'Use el enlace si el video es muy pesado para subirlo. Si edita un material aprobado, vuelve a revisión.' },
    { nombre: 'tipo', etiqueta: 'Tipo', tipo: 'select', requerido: true, opciones: [{ valor: 'imagen', texto: 'Imagen' }, { valor: 'video', texto: 'Video' }] },
  ],
};

/** Métricas de una pauta publicada: la última captura y el formulario para registrar una nueva. */
function MetricasPauta({ r, recargar }: { r: Registro; recargar: () => void }) {
  const { puede } = useSesion();
  const [lista, setLista] = useState<Registro[] | null>(null);
  if (r.estado !== 'publicada' || !puede('metricas.ver')) return null;
  return (
    <>
      <BotonAccion titulo="Métricas" icono={BarChart3} onClick={() => api.get<Registro[]>(`/pautas/${r.id}/metricas`).then(setLista)} />
      {lista && (
        <Modal titulo="Métricas de la publicación" onCerrar={() => setLista(null)} ancho="52rem">
          {lista.length === 0 ? <p className="aviso-vacio">Aún no se registraron métricas. Cópielas de la publicación (o de la audiencia estimada, si es TV) con el botón de abajo.</p> : (
            <div className="tabla-contenedor metricas-tabla">
              <table className="tabla"><thead><tr><th>Fecha</th><th>Hora</th><th className="num">Vistas</th><th className="num">Reacciones</th><th className="num">Comentarios</th><th className="num">Compartidos</th></tr></thead>
                <tbody>{lista.map((m) => (
                  <tr key={String(m.id)}><td>{fecha(m.fecha_captura as string)}</td><td>{hora(String(m.fecha_captura))}</td>
                    {(['vistas', 'reacciones', 'comentarios', 'compartidos'] as const).map((k) => <td key={k} className="num">{Number(m[k]).toLocaleString('es-BO')}</td>)}</tr>))}</tbody></table>
            </div>
          )}
          {puede('metricas.crear') && (
            <div className="metricas-pie">
              <AccionConFormulario conTexto titulo="Registrar métricas" icono={BarChart3} ruta={`/pautas/${r.id}/metricas`}
                                   exito="Métricas registradas." recargar={() => { setLista(null); recargar(); }}
                                   ayuda={<p className="ayuda">Anote las cifras que se ven hoy en la publicación. Cada registro queda con su fecha, así se ve cómo crece.</p>}
                                   campos={['vistas', 'reacciones', 'comentarios', 'compartidos'].map((n) => (
                                     { nombre: n, etiqueta: n.charAt(0).toUpperCase() + n.slice(1), tipo: 'number', min: 0, ejemplo: '120', requerido: true }))} />
              {!!r.url_publicacion && <small className="ayuda">También puede usar «Capturar métricas (scraping)» en la tabla para leerlas de la página.</small>}
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

export const pautas: Modulo = {
  permisos: { ver: 'pautas.ver', crear: 'pautas.crear' },
  ruta: '/pautas', titulo: 'Pautas', singular: 'Pauta', ejemploBusqueda: 'Reel', textoNuevo: 'Programar',
  descripcion: 'Programación en la TV y las redes. En una misma cuenta los horarios no se cruzan.',
  filtros: [{ nombre: 'estado', etiqueta: 'Estado', opciones: [
    { valor: 'programada', texto: 'Programada' }, { valor: 'publicada', texto: 'Publicada' }, { valor: 'cancelada', texto: 'Cancelada' }] }],
  columnas: [
    { titulo: 'Material', valor: (r) => <strong>{s((r.material as Registro)?.titulo)}</strong> },
    { titulo: 'Servicio', valor: (r) => s(((r.detalle as Registro)?.servicio as Registro)?.nombre) },
    { titulo: 'Dónde', valor: (r) => `${s((r.cuenta as Registro)?.red_social)} · ${s((r.cuenta as Registro)?.nombre_cuenta)}` },
    { titulo: 'Tipo', valor: (r) => texto(TIPOS_PAUTA, r.tipo) },
    { titulo: 'Inicio', valor: (r) => fechaHora(r.inicio as string) },
    { titulo: 'Fin', valor: (r) => fechaHora(r.fin as string) },
    { titulo: 'Estado', valor: (r) => <Estado valor={String(r.estado)} /> },
    { titulo: 'Publicación', valor: (r) => (r.url_publicacion ? <a className="enlace" href={String(r.url_publicacion)} target="_blank" rel="noreferrer">Ver</a>
      : r.estado === 'publicada' ? <span className="ayuda">Emitida en TV, sin enlace</span> : '—'), ancho: true },
  ],
  accionesExtra: (r, recargar) => <AccionesPauta r={r} recargar={recargar} />,
  // Programada la pauta: de vuelta al contrato para ver el avance de sus publicaciones
  trasGuardar: (g, nuevo) => (nuevo && (g.material as Registro)?.cotizacion_id ? `/panel/contratos/${(g.material as Registro).cotizacion_id}` : undefined),
  campos: [
    { nombre: 'material_id', etiqueta: 'Material aprobado', tipo: 'select', opciones: opcionesMaterialAprobado, requerido: true, ancho: true },
    { nombre: 'publicacion', etiqueta: 'Publicación a programar', tipo: 'select', requerido: true, ancho: true, ejemplo: 'Primero elija el material',
      segun: { campo: 'material_id', cargar: opcionesPublicaciones },
      ayuda: 'Lo que compró la cotización de ese material. El tipo y la red salen del servicio.' },
    { nombre: 'inicio', etiqueta: 'Inicio', tipo: 'fechahora', requerido: true },
    { nombre: 'fin', etiqueta: 'Fin', tipo: 'fechahora', requerido: true, mostrarSi: (v) => String(v.publicacion ?? '').includes('|en_vivo|'),
      ayuda: 'Solo para transmisiones en vivo; lo demás ocupa 1 minuto.' },
  ],
};

export function AccionesPauta({ r, recargar }: { r: Registro; recargar: () => void }) {
  const { puede } = useSesion();
  return (
    <>
      {r.estado === 'programada' && puede('pautas.editar') && (
        <>
          {(r.cuenta as Registro)?.red_social === 'TV'
            // En la TV abierta el enlace es opcional: una transmisión en vivo o grabación sirve de referencia al cliente
            ? <AccionConFormulario titulo="Marcar como emitida en TV" icono={Send} clase="btn-editar" ruta={`/pautas/${r.id}/publicar`}
                                   exito="Pauta marcada como emitida." recargar={recargar} textoBoton="Confirmar"
                                   campos={[{ nombre: 'url_publicacion', etiqueta: 'Enlace de la transmisión (opcional)', tipo: 'url', ejemplo: 'https://www.youtube.com/@canal11tvuuagrm/live', ancho: true,
                                     ayuda: 'Vivo o grabación en YouTube o Facebook, como referencia para el cliente. Vacío = solo emitida en TV.' }]} />
            : <AccionConFormulario titulo="Marcar como publicada" icono={Send} clase="btn-editar" ruta={`/pautas/${r.id}/publicar`}
                                   exito="Pauta publicada." recargar={recargar}
                                   campos={[{ nombre: 'url_publicacion', etiqueta: 'Enlace de la publicación', tipo: 'url', ejemplo: 'https://www.facebook.com/canal11tvuuagrm/videos/...', requerido: true, ancho: true }]} />}
          <AccionDirecta titulo="Cancelar pauta" icono={Ban} clase="btn-eliminar" ruta={`/pautas/${r.id}/cancelar`} exito="Pauta cancelada." recargar={recargar} />
        </>
      )}
      {r.estado === 'publicada' && !!r.url_publicacion && puede('metricas.crear') && (
        <AccionDirecta titulo="Capturar métricas (scraping)" icono={Radar} ruta={`/pautas/${r.id}/capturar`}
                       exito="Métricas capturadas de la publicación." recargar={recargar} />
      )}
      <MetricasPauta r={r} recargar={recargar} />
    </>
  );
}

// --------------------------------------------------------------------------- pagos
/** Ver el QR de un pago pendiente y consultar a PagoFácil si ya se pagó. */
/** QR de PagoFácil abierto: consulta cada 10 s y se cierra solo cuando el pago queda confirmado. */
export function ModalQr({ pago, onCerrar }: { pago: Pago; onCerrar: () => void }) {
  const avisar = useAvisar();
  // Al confirmarse: el QR se va ('saliendo'), aparece el check verde ('listo') y el modal se cierra solo
  const [fase, setFase] = useState<'esperando' | 'saliendo' | 'listo'>('esperando');
  // En refs: si el padre se vuelve a dibujar, la consulta de cada 10 s no se reinicia
  const cerrar = useRef(onCerrar); cerrar.current = onCerrar;
  const avisarRef = useRef(avisar); avisarRef.current = avisar;
  useEffect(() => {
    let activo = true;
    const tiempos: number[] = [];
    // La siguiente consulta sale 10 s después de que termina la anterior (PagoFácil pide cada 10 s): nunca se enciman
    const siguiente = () => { if (activo) tiempos.push(window.setTimeout(consultar, 10000)); };
    const consultar = () => api.post<Pago>(`/pagos/${pago.id}/verificar`).then((p) => {
      if (!activo) return;
      if (p.estado === 'pagado') {
        activo = false;
        setFase('saliendo');
        tiempos.push(window.setTimeout(() => setFase('listo'), 400));
        tiempos.push(window.setTimeout(() => { avisarRef.current('Pago recibido. La cuota quedó pagada.'); cerrar.current(); }, 2600));
      } else if (p.estado === 'anulado') { avisarRef.current(p.aviso ?? 'PagoFácil anuló este QR.', true); cerrar.current(); }
      else siguiente();
    }).catch(siguiente);
    siguiente();
    return () => { activo = false; tiempos.forEach(clearTimeout); };
  }, [pago.id]);

  const n = pago.cuota?.cotizacion?.nro_cuotas ?? 1;
  const cuota = n > 1 ? `Cuota ${pago.cuota?.nro} de ${n}` : 'Pago único';
  return (
    <Modal titulo={fase === 'listo' ? 'Pago confirmado' : 'Pagar con QR'} onCerrar={onCerrar} ancho="30rem">
      {fase === 'listo' ? (
        <div className="pago-confirmado" role="status" aria-live="polite">
          <svg viewBox="0 0 52 52" aria-hidden="true">
            <circle cx="26" cy="26" r="24" />
            <path d="M15 27l7 7 15-16" />
          </svg>
          <strong>¡Listo! Pago recibido</strong>
          <span>{cuota} · {bs(pago.monto)} Bs</span>
        </div>
      ) : (
        <div className={`pago-listo${fase === 'saliendo' ? ' qr-saliendo' : ''}`}>
          {pago.qr_base64 ? <img className="qr-pago qr-grande" src={`data:image/png;base64,${pago.qr_base64}`} alt="Código QR de pago" />
            : <p className="aviso-vacio">PagoFácil no devolvió la imagen.</p>}
          <p className="qr-monto">
            <span>{cuota}</span>
            <strong>{bs(pago.monto)} Bs</strong>
          </p>
        </div>
      )}
    </Modal>
  );
}

export function VerQr({ pago, recargar }: { pago: Registro; recargar: () => void }) {
  const avisar = useAvisar();
  const [qr, setQr] = useState<Pago | null>(null);
  if (pago.metodo !== 'qr' || pago.estado !== 'pendiente') return null;
  return (
    <>
      <BotonAccion titulo="Ver QR" icono={QrCode} onClick={() => api.get<Pago>(`/pagos/${pago.id}`).then(setQr).catch((e: ErrorApi) => avisar(e.message, true))} />
      <BotonAccion titulo="Ya pagué: verificar" icono={RefreshCw} onClick={async () => {
        try {
          const p = await api.post<Pago>(`/pagos/${pago.id}/verificar`);
          avisar(p.aviso ?? 'Consulta enviada a PagoFácil.', p.estado === 'anulado');
          recargar();
        } catch (e) { const err = e as ErrorApi; avisar(err.campos.pago ?? err.message, true); }
      }} />
      {qr && <ModalQr pago={qr} onCerrar={() => { setQr(null); recargar(); }} />}
    </>
  );
}

function AccionesPago({ r, recargar }: { r: Registro; recargar: () => void }) {
  const { puede } = useSesion();
  if (r.estado !== 'pendiente') return null;
  return (
    <>
      <VerQr pago={r} recargar={recargar} />
      {puede('pagos.confirmar') && r.metodo !== 'qr' && (
        <AccionConFormulario titulo="Confirmar pago" icono={Check} clase="btn-editar" ruta={`/pagos/${r.id}/confirmar`} exito="Pago confirmado."
                             recargar={recargar} ayuda={<p>Verifique el comprobante del {texto(METODOS_PAGO, r.metodo).toLowerCase()} antes de confirmar.</p>}
                             campos={[{ nombre: 'nro_transaccion', etiqueta: 'N° de transacción o comprobante', ejemplo: 'TRX-884512', requerido: true, ancho: true }]} />
      )}
      <AccionDirecta titulo="Anular pago" icono={X} clase="btn-eliminar" ruta={`/pagos/${r.id}/anular`} exito="Pago anulado." recargar={recargar} />
    </>
  );
}

export const pagos: Modulo = {
  permisos: { ver: 'pagos.ver' },
  ruta: '/pagos', titulo: 'Historial de pagos', singular: 'Pago', busquedaServidor: true, ejemploBusqueda: 'Cliente, contrato o pedido', filtroFecha: 'Fecha de pago',
  descripcion: 'Pagos únicos y cuotas, por QR (se confirma solo con PagoFácil) o en efectivo en caja.',
  filtros: [
    { nombre: 'estado', etiqueta: 'Estado', opciones: [{ valor: 'pendiente', texto: 'Pendiente' }, { valor: 'pagado', texto: 'Pagado' }, { valor: 'anulado', texto: 'Anulado' }] },
    { nombre: 'metodo', etiqueta: 'Método', opciones: METODOS_PAGO },
  ],
  columnas: [
    { titulo: 'Pedido', valor: (r) => <strong>{s(r.pedido)}</strong> },
    { titulo: 'Cliente', valor: (r) => persona(r.usuario) },
    { titulo: 'Contrato', valor: (r) => {
      const c = r.cuota as Registro; const k = c?.cotizacion as Registro | undefined;
      if (!c) return '—';
      const n = Number(k?.nro_cuotas ?? 1);
      return <><span>Contrato #{s(c.cotizacion_id)} · {n === 1 ? 'pago único' : `cuota ${s(c.nro)} de ${n}`}</span>
        {k && <small className="ayuda" style={{ display: 'block' }}>Total del contrato: {bs(String(k.total))} Bs</small>}</>;
    } },
    { titulo: 'Método', valor: (r) => texto(METODOS_PAGO, r.metodo) },
    { titulo: 'Monto', valor: (r) => `${bs(String(r.monto))} Bs` },
    { titulo: 'Estado', valor: (r) => <Estado valor={String(r.estado)} /> },
    { titulo: 'Pagado', valor: (r) => fechaHora(r.pagado_en as string) },
    { titulo: 'Transacción', valor: (r) => s(r.nro_transaccion) },
  ],
  accionesExtra: (r, recargar) => <AccionesPago r={r} recargar={recargar} />,
  campos: [],
};

// --------------------------------------------------------------------------- reportes y seguridad
export const bitacora: Modulo = {
  permisos: { ver: 'bitacora.ver' },
  ruta: '/bitacora', titulo: 'Bitácora', singular: 'Registro', busquedaServidor: true, ejemploBusqueda: 'Correo del usuario',
  descripcion: 'Inicios de sesión aceptados y fallidos, cierres de sesión y lo que hizo cada usuario en el sistema.',
  filtroFecha: 'Fecha',
  filtros: [{ nombre: 'evento', etiqueta: 'Evento', opciones: [
    { valor: 'login_ok', texto: 'Login aceptado' }, { valor: 'login_fallido', texto: 'Login fallido' },
    { valor: 'logout', texto: 'Cierre de sesión' }, { valor: 'acceso', texto: 'Acceso a recurso' }] }],
  columnas: [
    { titulo: 'Fecha', valor: (r) => fecha(String(r.fecha).slice(0, 10)) },
    { titulo: 'Hora', valor: (r) => String(r.fecha).slice(11, 16) },
    { titulo: 'Evento', valor: (r) => <Estado valor={String(r.evento)} /> },
    { titulo: 'Usuario', valor: (r) => s(r.usuario ?? r.email) },
    { titulo: 'Acción', valor: (r) => (r.evento === 'acceso' ? s(r.accion) : '—') },
    { titulo: 'Navegador', valor: (r) => s(r.navegador) },
  ],
  campos: [],
};

export const usuarios: Modulo = {
  permisos: { ver: 'usuarios.ver', crear: 'usuarios.crear', editar: 'usuarios.editar', eliminar: 'usuarios.eliminar' },
  ruta: '/usuarios', titulo: 'Usuarios', singular: 'Usuario', busquedaServidor: true, ejemploBusqueda: 'Nombre, correo o CI',
  descripcion: 'Cuentas del personal y de los anunciantes. El rol define qué puede hacer cada uno (matriz de acceso).',
  columnasModal: 2, textoEliminar: 'eliminar',
  filtros: [{ nombre: 'rol_id', etiqueta: 'Rol', opciones: opcionesRoles }],
  columnas: [
    { titulo: 'Usuario', valor: (r) => <strong>{persona(r)}</strong> },
    { titulo: 'Correo', valor: (r) => s(r.email) },
    { titulo: 'CI/NIT', valor: (r) => s(r.ci_nit) },
    { titulo: 'Teléfono', valor: (r) => s(r.telefono) },
    { titulo: 'Rol', valor: (r) => s((r.rol as Registro)?.nombre) },
    { titulo: 'Estado', valor: (r) => <Estado valor={!!r.estado} /> },
  ],
  campos: [
    { nombre: 'nombres', etiqueta: 'Nombres', ejemplo: 'Ana María', requerido: true },
    { nombre: 'apellidos', etiqueta: 'Apellidos', ejemplo: 'Rojas Suárez', requerido: true },
    { nombre: 'email', etiqueta: 'Correo', tipo: 'email', ejemplo: 'ana.rojas@gmail.com', requerido: true },
    { nombre: 'rol_id', etiqueta: 'Rol', tipo: 'select', opciones: opcionesRoles, requerido: true },
    { nombre: 'ci_nit', etiqueta: 'CI/NIT', ejemplo: '7894561', requerido: true },
    { nombre: 'telefono', etiqueta: 'Teléfono', tipo: 'tel', ejemplo: '70012345', requerido: true },
    { nombre: 'password', etiqueta: 'Contraseña', tipo: 'password', ejemplo: 'Clave2026', ancho: true,
      ayuda: 'Al editar, déjela vacía para conservar la actual. Mínimo 8 caracteres con letras y números.' },
    ACTIVO,
  ],
};

export const roles: Modulo = {
  permisos: { ver: 'roles.ver', crear: 'roles.crear', editar: 'roles.editar', eliminar: 'roles.eliminar' },
  ruta: '/roles', titulo: 'Roles', singular: 'Rol', ejemploBusqueda: 'Encargado',
  descripcion: 'Roles del negocio. Lo que puede hacer cada uno está en la matriz de acceso de la base de datos.',
  columnas: [
    { titulo: 'Rol', valor: (r) => <strong>{s(r.nombre)}</strong> },
    { titulo: 'Descripción', valor: (r) => s(r.descripcion) },
    { titulo: 'Alcance', valor: (r) => (r.solo_propios ? 'Solo lo suyo' : 'Todo') },
    { titulo: 'Usuarios', valor: (r) => s(r.usuarios_count) },
  ],
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', ejemplo: 'Supervisor', requerido: true, ancho: true },
    { nombre: 'descripcion', etiqueta: 'Descripción', ejemplo: 'Revisa el material antes de publicarlo', ancho: true },
    { nombre: 'solo_propios', etiqueta: 'Solo ve sus propias cotizaciones y pagos (como un anunciante)', tipo: 'casilla', inicial: false, ancho: true },
  ],
};

// --------------------------------------------------------------------------- scraping: páginas sospechosas
const REDES_BUSQUEDA: Opcion[] = ['Facebook', 'Instagram', 'TikTok', 'YouTube'].map((r) => ({ valor: r, texto: r }));

/** "Buscar en redes": rastrea la palabra en Facebook, Instagram, TikTok y YouTube (vía DuckDuckGo). */
function BuscarPaginas({ recargar }: { recargar: () => void }) {
  const { puede } = useSesion();
  const avisar = useAvisar();
  const [abierto, setAbierto] = useState(false);
  const [palabra, setPalabra] = useState('Canal 11 TVU');
  const [error, setError] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [resultado, setResultado] = useState<{ buscador: string; encontradas: number; oficiales: number; nuevas: number; pendientes: number } | null>(null);
  if (!puede('paginas.buscar')) return null;

  const buscar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (palabra.trim().length < 3) return setError('Escriba al menos 3 letras.');
    setBuscando(true); setError(''); setResultado(null);
    try {
      setResultado(await api.post('/paginas/buscar', { palabra: palabra.trim() }));
      recargar();
    } catch (err) {
      setError((err as ErrorApi).campos.palabra ?? (err as ErrorApi).message);
      avisar((err as ErrorApi).message, true);
    } finally { setBuscando(false); }
  };

  return (
    <>
      <button type="button" className="btn btn-principal" onClick={() => { setAbierto(true); setResultado(null); }}><Search /> Buscar en redes</button>
      {abierto && (
        <Modal titulo="Buscar páginas sospechosas" onCerrar={() => setAbierto(false)} ancho="30rem">
          <form className="formulario" onSubmit={buscar} noValidate>
            <p className="ayuda">Se busca en Facebook, Instagram, TikTok y YouTube con un buscador (Yahoo, DuckDuckGo o Brave: si uno no responde se usa el siguiente). Las cuentas oficiales (Cuentas de redes) no se cuentan como sospechosas. Si el buscador limita las consultas, espere unos minutos y vuelva a intentar.</p>
            <div className="campo ancho">
              <label htmlFor="palabra">Palabra o nombre a buscar</label>
              <input id="palabra" className={`entrada${error ? ' invalida' : ''}`} value={palabra} maxLength={80} placeholder="Canal 11 TVU"
                     onChange={(e) => setPalabra(e.target.value)} />
              {error && <span className="error">{error}</span>}
            </div>
            {resultado && (
              <div className="resultado-busqueda" role="status">
                <strong>{resultado.nuevas} {resultado.nuevas === 1 ? 'página nueva sospechosa' : 'páginas nuevas sospechosas'}</strong>
                <small>{resultado.encontradas} páginas encontradas con {resultado.buscador} · {resultado.oficiales} son cuentas oficiales · {resultado.pendientes} por revisar en total</small>
              </div>
            )}
            <div className="pie-formulario">
              <button type="submit" className="btn btn-guardar" disabled={buscando}>{buscando && <span className="giro" />}{buscando ? 'Buscando… (unos segundos)' : 'Buscar'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function RevisarPagina({ r, recargar }: { r: Registro; recargar: () => void }) {
  const { puede } = useSesion();
  if (r.estado !== 'detectada' || !puede('paginas.revisar')) return null;
  return (
    <>
      <AccionDirecta titulo="Denunciar (suplanta al canal)" icono={Flag} clase="btn-eliminar" ruta={`/paginas/${r.id}/denunciada`} exito="Página marcada como denunciada." recargar={recargar} />
      <AccionDirecta titulo="Descartar (no es un problema)" icono={X} ruta={`/paginas/${r.id}/descartada`} exito="Página descartada." recargar={recargar} />
    </>
  );
}

export const paginas: Modulo = {
  permisos: { ver: 'paginas.ver', crear: 'paginas.buscar' },
  ruta: '/paginas', titulo: 'Páginas sospechosas', singular: 'Página', ejemploBusqueda: 'Nombre o enlace', textoNuevo: 'Registrar a mano',
  descripcion: 'Páginas en redes que usan el nombre del canal sin ser cuentas oficiales, encontradas por scraping. Denúncielas o descártelas.',
  filtros: [
    { nombre: 'estado', etiqueta: 'Estado', opciones: [{ valor: 'detectada', texto: 'Por revisar' }, { valor: 'denunciada', texto: 'Denunciada' }, { valor: 'descartada', texto: 'Descartada' }] },
    { nombre: 'red_social', etiqueta: 'Red', opciones: REDES_BUSQUEDA },
  ],
  herramientas: (recargar) => <BuscarPaginas recargar={recargar} />,
  columnas: [
    { titulo: 'Red', valor: (r) => s(r.red_social) },
    { titulo: 'Página', valor: (r) => <a className="enlace" href={String(r.url)} target="_blank" rel="noreferrer">{s(r.nombre_pagina)}</a> },
    { titulo: 'Seguidores', valor: (r) => (Number(r.seguidores) ? Number(r.seguidores).toLocaleString('es-BO') : '—') },
    { titulo: 'Palabra', valor: (r) => s(r.palabra_clave) },
    { titulo: 'Estado', valor: (r) => <Estado valor={String(r.estado)} texto={r.estado === 'detectada' ? 'Por revisar' : undefined} /> },
    { titulo: 'Detectada', valor: (r) => fechaHora(r.created_at as string) },
    { titulo: 'Enlace', valor: (r) => s(r.url), ancho: true },
    { titulo: 'Revisada por', valor: (r) => s(r.revisor) },
  ],
  accionesExtra: (r, recargar) => <RevisarPagina r={r} recargar={recargar} />,
  campos: [
    { nombre: 'red_social', etiqueta: 'Red', tipo: 'select', opciones: REDES_BUSQUEDA, requerido: true },
    { nombre: 'seguidores', etiqueta: 'Seguidores', tipo: 'number', min: 0, ejemplo: '850' },
    { nombre: 'nombre_pagina', etiqueta: 'Nombre de la página', ejemplo: 'Canal 11 TVU Oficial', requerido: true, ancho: true },
    { nombre: 'url', etiqueta: 'Enlace', tipo: 'url', ejemplo: 'https://www.facebook.com/canal11tvu.falso', requerido: true, ancho: true },
    { nombre: 'palabra_clave', etiqueta: 'Palabra clave', ejemplo: 'Canal 11 TVU', requerido: true, ancho: true, inicial: 'Canal 11 TVU' },
  ],
};

