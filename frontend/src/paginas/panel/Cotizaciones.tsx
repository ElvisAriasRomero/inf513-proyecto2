/** Cotización: armarla (servicios + pago único o en cuotas), aprobarla y pagar cada cuota con un método registrado. */
import { ArrowLeft, Banknote, CalendarPlus, Check, CreditCard, Lock, Minus, Plus, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, ErrorApi, listarTodo, recurso } from '../../api/cliente';
import type { Cotizacion, Cuota, Pago, Registro, Servicio } from '../../api/tipos';
import { bs, Cargando, Confirmar, Estado, fecha, fechaHora, nombreCotizacion } from '../../componentes/comunes';
import { Selector } from '../../componentes/Selector';
import { useAvisar } from '../../contexto/avisos';
import { useSesion } from '../../contexto/sesion';
import { ModalTarjeta } from '../../componentes/PagoTarjeta';
import { AccionesPauta, BotonAccion, TIPOS_PAUTA } from './modulos';

// ---------------------------------------------------------------------------
// Nueva cotización (y editar una que aún no se aprobó: /cotizaciones/:id/editar)
// ---------------------------------------------------------------------------
export function CotizacionNueva() {
  const { usuario, puede } = useSesion();
  const { id: editarId } = useParams();
  const navegar = useNavigate();
  const avisar = useAvisar();
  const [parametros] = useSearchParams();
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [clientes, setClientes] = useState<{ valor: number; texto: string }[]>([]);
  const inicial = Number(parametros.get('servicio'));
  const [items, setItems] = useState<{ servicio_id: number; cantidad: number }[]>(inicial ? [{ servicio_id: inicial, cantidad: 1 }] : []);
  const [clienteId, setClienteId] = useState('');
  const [tipoPago, setTipoPago] = useState<'contado' | 'cuotas'>('contado');
  const [nroCuotas, setNroCuotas] = useState(3);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  // El personal cotiza para un cliente; el anunciante (rol "solo lo suyo") cotiza para sí mismo
  const paraOtro = puede('usuarios.ver');

  useEffect(() => {
    listarTodo<Servicio>('/servicios').then(setServicios).catch(() => undefined);
    if (paraOtro) {
      listarTodo<Registro>('/roles').then((roles) => {
        const cliente = roles.find((r) => r.solo_propios);
        return listarTodo<Registro>(`/usuarios?rol_id=${cliente?.id ?? ''}`);
      }).then((l) => setClientes(l.map((u) => ({ valor: u.id as number, texto: `${u.nombres} ${u.apellidos} · ${u.email}` })))).catch(() => undefined);
    }
  }, [paraOtro]);

  // Editar: se cargan los servicios, la forma de pago y el cliente de la cotización
  useEffect(() => {
    if (!editarId) return;
    api.get<Cotizacion>(`/cotizaciones/${editarId}`).then((c) => {
      setItems((c.detalles ?? []).map((d) => ({ servicio_id: d.servicio_id, cantidad: d.cantidad })));
      setTipoPago(c.tipo_pago);
      if (c.tipo_pago === 'cuotas') setNroCuotas(c.nro_cuotas);
      setClienteId(String(c.cliente_id));
    }).catch((e: ErrorApi) => { avisar(e.message, true); navegar('/panel/cotizaciones'); });
  }, [editarId, avisar, navegar]);

  const precio = (id: number) => Number(servicios.find((s) => s.id === id)?.precio ?? 0);
  const total = items.reduce((t, i) => t + precio(i.servicio_id) * i.cantidad, 0);
  const cambiar = (id: number, delta: number) =>
    setItems((l) => l.map((i) => (i.servicio_id === id ? { ...i, cantidad: Math.min(100, Math.max(1, i.cantidad + delta)) } : i)));
  const alternar = (id: number) =>
    setItems((l) => (l.some((i) => i.servicio_id === id) ? l.filter((i) => i.servicio_id !== id) : [...l, { servicio_id: id, cantidad: 1 }]));

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    // Validación en el navegador (la misma que hace el backend), con mensajes en español
    const v: Record<string, string> = {};
    if (paraOtro && !clienteId) v.cliente_id = 'Elija el cliente.';
    if (items.length === 0) v.detalles = 'Agregue al menos un servicio.';
    if (tipoPago === 'cuotas' && (nroCuotas < 2 || nroCuotas > 12)) v.nro_cuotas = 'Las cuotas deben ser de 2 a 12.';
    setErrores(v);
    if (Object.keys(v).length) return;
    setEnviando(true);
    try {
      const cuerpo = {
        cliente_id: paraOtro ? Number(clienteId) : undefined, tipo_pago: tipoPago, nro_cuotas: tipoPago === 'cuotas' ? nroCuotas : null, detalles: items,
      };
      const c = editarId ? await api.put<Cotizacion>(`/cotizaciones/${editarId}`, cuerpo) : await api.post<Cotizacion>('/cotizaciones', cuerpo);
      avisar(editarId ? 'Cotización actualizada.' : 'Cotización registrada.');
      navegar(`/panel/cotizaciones/${c.id}`);
    } catch (err) {
      setErrores((err as ErrorApi).campos);
      avisar((err as ErrorApi).message, true);
    } finally { setEnviando(false); }
  };

  return (
    <section className="pagina-centrada pagina-cotizador">
      <header className="encabezado-pagina">
        <div>
          <Link to="/panel/cotizaciones" className="enlace volver-panel"><ArrowLeft /> Cotizaciones</Link>
          <h1>{editarId ? `Editar cotización #${editarId}` : 'Nueva cotización'}</h1>
          <p>{paraOtro ? 'Arme la propuesta para el anunciante.' : `Hola ${usuario?.nombres}: elija los espacios que quiere contratar.`}</p>
        </div>
      </header>
      <form className="cotizador" onSubmit={enviar} noValidate>
        <div className="tarjeta">
          {paraOtro && (
            <div className="campo">
              <label htmlFor="cliente">Cliente</label>
              <Selector id="cliente" opciones={clientes} valor={clienteId} onCambio={setClienteId} ejemplo="Buscar anunciante..." invalido={!!errores.cliente_id}
                        deshabilitado={!!editarId} />
              {errores.cliente_id && <span className="error">{errores.cliente_id}</span>}
            </div>
          )}
          <h2>Servicios</h2>
          {errores.detalles && <span className="error">{errores.detalles}</span>}
          <ul className="lista-servicios">
            {servicios.map((s) => {
              const item = items.find((i) => i.servicio_id === s.id);
              return (
                <li key={s.id} className={item ? 'elegido' : ''}>
                  <label className="casilla">
                    <input type="checkbox" checked={!!item} onChange={() => alternar(s.id)} />
                    <span><strong>{s.nombre}</strong><small>{s.descripcion}</small></span>
                  </label>
                  <span className="precio">{bs(s.precio)} Bs</span>
                  {item && (
                    <span className="cantidad" aria-label={`Cantidad de ${s.nombre}`}>
                      <button type="button" onClick={() => cambiar(s.id, -1)} aria-label="Menos"><Minus /></button>
                      <b>{item.cantidad}</b>
                      <button type="button" onClick={() => cambiar(s.id, 1)} aria-label="Más"><Plus /></button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <aside className="tarjeta resumen-cotizacion">
          <h2>Forma de pago</h2>
          <div className="opciones-pago" role="radiogroup" aria-label="Forma de pago">
            <button type="button" role="radio" aria-checked={tipoPago === 'contado'} className={tipoPago === 'contado' ? 'activo' : ''}
                    onClick={() => setTipoPago('contado')}><Banknote /><span><strong>Pago único</strong><small>Todo en un pago</small></span></button>
            <button type="button" role="radio" aria-checked={tipoPago === 'cuotas'} className={tipoPago === 'cuotas' ? 'activo' : ''}
                    onClick={() => setTipoPago('cuotas')}><CreditCard /><span><strong>Plan de pagos</strong><small>En cuotas mensuales</small></span></button>
          </div>
          {tipoPago === 'cuotas' && (
            <div className="campo">
              <label htmlFor="cuotas">Número de cuotas</label>
              <input id="cuotas" type="number" className={`entrada${errores.nro_cuotas ? ' invalida' : ''}`} min={2} max={12} value={nroCuotas}
                     onChange={(e) => setNroCuotas(Number(e.target.value))} />
              {errores.nro_cuotas && <span className="error">{errores.nro_cuotas}</span>}
            </div>
          )}
          {/* Lo elegido a la vista: la lista de servicios tiene scroll y un servicio marcado puede quedar oculto */}
          <ul className="elegidos">
            {items.length === 0 ? <li className="aviso-vacio">Marque al menos un servicio.</li> : items.map((i) => (
              <li key={i.servicio_id}>
                <span>{servicios.find((s) => s.id === i.servicio_id)?.nombre ?? 'Servicio'}{i.cantidad > 1 && ` × ${i.cantidad}`}</span>
                <span>{bs(precio(i.servicio_id) * i.cantidad)} Bs</span>
                <button type="button" onClick={() => alternar(i.servicio_id)} title="Quitar" aria-label="Quitar servicio"><X /></button>
              </li>
            ))}
          </ul>
          <dl className="totales">
            <div><dt>Total</dt><dd>{bs(total)} Bs</dd></div>
            {tipoPago === 'cuotas' && nroCuotas >= 2 && <div><dt>{nroCuotas} cuotas de</dt><dd>≈ {bs(total / nroCuotas)} Bs</dd></div>}
          </dl>
          <button type="submit" className="btn btn-registro btn-bloque" disabled={enviando}>{enviando && <span className="giro" />}{editarId ? 'Guardar cambios' : 'Registrar cotización'}</button>
        </aside>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Cuotas: se pagan con tarjeta por Stripe (el cliente desde su cuenta o el Encargado en caja) o en efectivo (en caja)
// ---------------------------------------------------------------------------
/** propia: la cotización es del usuario (ve "Pagar con tarjeta"); el personal cobra en caja con tarjeta o efectivo. */
export function TablaCuotas({ cuotas, recargar, pagable, propia }: { cuotas: Cuota[]; recargar: () => void; pagable: boolean; propia: boolean }) {
  const { puede } = useSesion();
  const avisar = useAvisar();
  const [cobrando, setCobrando] = useState<Cuota | null>(null);
  const [generando, setGenerando] = useState<number | null>(null);
  const [cobro, setCobro] = useState<Pago | null>(null);

  /** Crea el cobro en Stripe (a nombre del cliente de la cotización) y abre la tarjeta para pagarlo. */
  const pagarConTarjeta = async (c: Cuota) => {
    setGenerando(c.id);
    try {
      setCobro(await api.post<Pago>(`/cuotas/${c.id}/pagar`));
    } catch (e) {
      const err = e as ErrorApi;
      avisar(err.campos.pago ?? err.campos.cuota ?? err.message, true);
      recargar();   // por si la cuota cambió mientras tanto (ej. ya se cobró en efectivo)
    } finally { setGenerando(null); }
  };

  return (
    <>
      <div className="tabla-contenedor">
        <table className="tabla">
          <thead><tr><th>Cuota</th><th>Vence</th><th>Monto</th><th>Estado</th><th>Pago</th><th className="col-acciones">Acciones</th></tr></thead>
          <tbody>
            {cuotas.map((c) => {
              const ultimo = c.pagos?.[0];
                            const pendiente = pagable && c.estado !== 'pagada';
              return (
                <tr key={c.id}>
                  <td data-titulo="Cuota"><strong>{cuotas.length === 1 ? 'Pago único' : `${c.nro} de ${cuotas.length}`}</strong></td>
                  <td data-titulo="Vence">{fecha(c.vencimiento)}</td>
                  <td data-titulo="Monto">{bs(c.monto)} Bs</td>
                  <td data-titulo="Estado"><Estado valor={c.estado} /></td>
                  <td data-titulo="Pago">{!ultimo ? '—' : (
                    // Solo cómo y cuándo: el estado ya está en la columna Estado
                    <>{ultimo.metodo === 'tarjeta' ? 'Tarjeta' : 'Efectivo'}
                      <small className="ayuda"> · {ultimo.estado === 'pagado' ? fecha(ultimo.pagado_en)
                        : ultimo.estado === 'pendiente' ? 'sin terminar' : 'anulado'}</small></>
                  )}</td>
                  <td className="col-acciones">
                    <div className="acciones">
                      {pendiente && (generando === c.id ? <span className="giro" aria-label="Preparando el pago" /> : (
                        propia && puede('pagos.pagar')
                          ? <button type="button" className="btn btn-registro btn-chico" onClick={() => pagarConTarjeta(c)}><CreditCard /> Pagar con tarjeta</button>
                          : puede('pagos.confirmar') && <BotonAccion titulo="Cobrar con tarjeta" icono={CreditCard} onClick={() => pagarConTarjeta(c)} />
                      ))}
                      {pendiente && puede('pagos.confirmar') && (
                        <BotonAccion titulo="Registrar pago en efectivo" icono={Banknote} clase="btn-editar" onClick={() => setCobrando(c)} />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {cobro && <ModalTarjeta pago={cobro} onCerrar={() => { setCobro(null); recargar(); }} />}
      {cobrando && (
        <Confirmar texto={`¿Registrar que el cliente pagó ${bs(cobrando.monto)} Bs en efectivo?`} accion="Registrar cobro" onNo={() => setCobrando(null)}
                   onSi={async () => {
                     try { await api.post(`/cuotas/${cobrando.id}/efectivo`); avisar('Cobro registrado.'); } catch (e) { avisar((e as ErrorApi).message, true); }
                     setCobrando(null); recargar();
                   }} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Publicaciones compradas y cuántas ya se programaron (cada servicio dice qué publica por unidad)
// ---------------------------------------------------------------------------
interface Publicacion { clave: string; servicio: string; texto: string; total: number; programadas: number; pendientes: number }

function PublicacionesCotizacion({ id, materiales, habilitada }: { id: number; materiales: Registro[]; habilitada: boolean }) {
  const { puede } = useSesion();
  // "Programar" de cada fila abre el formulario de pautas con el material aprobado y la publicación ya elegidos
  const material = materiales.find((m) => m.estado === 'aprobado');
  const programar = puede('pautas.crear') && habilitada;
  const [lista, setLista] = useState<Publicacion[] | null>(null);
  useEffect(() => { api.get<Publicacion[]>(`/cotizaciones/${id}/publicaciones`).then(setLista).catch(() => setLista([])); }, [id]);
  if (!lista) return <Cargando />;
  if (lista.length === 0) return <p className="aviso-vacio">Los servicios de esta cotización no tienen publicaciones definidas.</p>;
  const hechas = lista.reduce((t, p) => t + p.programadas, 0);
  const total = lista.reduce((t, p) => t + p.total, 0);
  return (
    <>
      <div className="barra-progreso" role="progressbar" aria-valuenow={hechas} aria-valuemin={0} aria-valuemax={total} aria-label="Programadas">
        <span style={{ width: `${total ? (hechas / total) * 100 : 0}%` }} />
      </div>
      <small className="ayuda">{hechas} de {total} publicaciones programadas{programar && hechas < total && <> · <Link className="enlace" to="/panel/pautas?nuevo">Programar pauta</Link></>}</small>
      <div className="tabla-contenedor" style={{ marginTop: '.6rem' }}>
        <table className="tabla">
          <thead><tr><th>Publicación</th><th>Servicio</th><th>Programadas</th><th>Estado</th>{programar && <th className="col-acciones">Acciones</th>}</tr></thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.clave}>
                <td data-titulo="Publicación"><strong>{p.texto}</strong></td>
                <td data-titulo="Servicio">{p.servicio}</td>
                <td data-titulo="Programadas">{p.programadas} de {p.total}</td>
                <td data-titulo="Estado">{p.pendientes === 0 ? <Estado valor="true" texto="Completa" /> : <Estado valor="pendiente" texto={`Faltan ${p.pendientes}`} />}</td>
                {programar && (
                  <td className="col-acciones" data-titulo="Acciones">
                    {p.pendientes > 0 && (
                      <div className="acciones">
                        {material
                          ? <Link className="btn btn-icono btn-ver" title={`Programar ${p.texto}`} aria-label={`Programar ${p.texto}`}
                                  to={`/panel/pautas?nuevo&material_id=${material.id}&publicacion=${encodeURIComponent(p.clave)}`}><CalendarPlus /></Link>
                          : <Link className="btn btn-icono btn-editar" title="Subir material (para programar hace falta uno aprobado)" aria-label="Subir material"
                                  to={`/panel/materiales?nuevo&cotizacion_id=${id}`}><Upload /></Link>}
                      </div>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Pautas del contrato: las ya publicadas o emitidas y las que faltan salir al aire. */
function PautasContrato({ id }: { id: number }) {
  const [lista, setLista] = useState<Registro[] | null>(null);
  const cargar = useCallback(() => { listarTodo<Registro>(`/pautas?cotizacion_id=${id}`).then(setLista).catch(() => setLista([])); }, [id]);
  useEffect(cargar, [cargar]);
  const n = (e: string) => (lista ?? []).filter((p) => p.estado === e).length;
  return (
    <section className="hoja-seccion">
      <h2>Pautas</h2>
      {!lista ? <Cargando filas={2} /> : lista.length === 0 ? (
        <p className="aviso-vacio">Todavía no hay pautas programadas para este contrato.</p>
      ) : (
        <>
          <small className="ayuda">{n('publicada')} publicadas · {n('programada')} por salir{n('cancelada') > 0 && ` · ${n('cancelada')} canceladas`}</small>
          <div className="tabla-contenedor" style={{ marginTop: '.6rem', minHeight: 0 }}>
            <table className="tabla">
              <thead><tr><th>Publicación</th><th>Dónde</th><th>Inicio</th><th>Estado</th><th>Enlace</th><th className="col-acciones">Acciones</th></tr></thead>
              <tbody>
                {lista.map((p) => {
                  const cuenta = p.cuenta as Registro | undefined;
                  return (
                    <tr key={String(p.id)}>
                      <td data-titulo="Publicación"><strong>{TIPOS_PAUTA.find((t) => t.valor === p.tipo)?.texto ?? String(p.tipo)}</strong>
                        <small className="ayuda" style={{ display: 'block' }}>{String((p.material as Registro)?.titulo ?? '')}</small></td>
                      <td data-titulo="Dónde">{String(cuenta?.red_social ?? '—')}</td>
                      <td data-titulo="Inicio">{fechaHora(p.inicio as string)}</td>
                      <td data-titulo="Estado"><Estado valor={String(p.estado)} /></td>
                      <td data-titulo="Enlace">{p.url_publicacion
                        ? <a className="enlace" href={String(p.url_publicacion)} target="_blank" rel="noreferrer">Ver</a>
                        : p.estado === 'publicada' ? <span className="ayuda">Emitida en TV</span> : '—'}</td>
                      {/* Las mismas acciones que en Pautas: publicar (o emitida en TV), cancelar, métricas */}
                      <td className="col-acciones"><div className="acciones"><AccionesPauta r={p} recargar={cargar} /></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Detalle
// ---------------------------------------------------------------------------
export function CotizacionDetalle() {
  const { id } = useParams();
  const { puede, usuario } = useSesion();
  const avisar = useAvisar();
  const navegar = useNavigate();
  const [cot, setCot] = useState<Cotizacion | null>(null);
  const [error, setError] = useState('');
  const [confirmar, setConfirmar] = useState<'aprobar' | 'rechazar' | null>(null);

  const cargar = useCallback(() => {
    api.get<Cotizacion>(`/cotizaciones/${id}`).then(setCot).catch((e: ErrorApi) => setError(e.message));
  }, [id]);
  useEffect(cargar, [cargar]);

  const accion = async () => {
    try {
      await api.post(`/cotizaciones/${id}/${confirmar}`);
      avisar(confirmar === 'aprobar' ? `Cotización aprobada: ahora es el Contrato #${cot!.id}.` : 'Cotización rechazada.');
      if (confirmar === 'aprobar') navegar(`/panel/contratos/${cot!.id}`, { replace: true });
      cargar();
    } catch (e) { avisar((e as ErrorApi).message, true); } finally { setConfirmar(null); }
  };

  if (error) return <div className="alerta">{error}</div>;
  if (!cot) return <Cargando />;
  const pagado = (cot.cuotas ?? []).filter((c) => c.estado === 'pagada').reduce((t, c) => t + Number(c.monto), 0);

  return (
    <section className="pagina-libre">
      <header className="encabezado-pagina">
        <div>
          <Link to="/panel/cotizaciones" className="enlace volver-panel"><ArrowLeft /> Cotizaciones</Link>
          <h1>{nombreCotizacion(cot)} <Estado valor={cot.estado} /></h1>
          <p>{cot.cliente?.nombres} {cot.cliente?.apellidos} · {fecha(cot.fecha)} · {cot.tipo_pago === 'contado' ? 'Pago único' : `Plan de ${cot.nro_cuotas} cuotas`}</p>
        </div>
        <div className="herramientas">
          {cot.estado === 'pendiente' && puede('cotizaciones.aprobar') && (
            <>
              <button type="button" className="btn btn-registro" onClick={() => setConfirmar('aprobar')}><Check /> Aprobar</button>
              <button type="button" className="btn btn-secundario" onClick={() => setConfirmar('rechazar')}><X /> Rechazar</button>
            </>
          )}
        </div>
      </header>

      {/* Todo el contrato en una sola hoja; cada parte separada por una línea */}
      <article className="tarjeta hoja-contrato">
      <section className="hoja-seccion hoja-resumen">
        <div>
          <h2>Servicios</h2>
          {/* Se ven 3 servicios; si hay más, la tabla se desplaza por dentro (el encabezado queda fijo) */}
          <div className="tabla-tres">
          <table className="tabla">
            <thead><tr><th>Servicio</th><th>Cantidad</th><th>Precio</th><th>Subtotal</th></tr></thead>
            <tbody>
              {cot.detalles?.map((d) => (
                <tr key={d.id}><td>{d.servicio.nombre}</td><td>{d.cantidad}</td><td>{bs(d.precio_unitario)} Bs</td><td>{bs(d.subtotal)} Bs</td></tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
        <dl className="hoja-totales">
          <div><dt>Total</dt><dd>{bs(cot.total)} Bs</dd></div>
          <div><dt>Pagado</dt><dd className="ok">{bs(pagado)} Bs</dd></div>
          <div><dt>Saldo</dt><dd className={Number(cot.total) - pagado > 0 ? 'deuda' : 'ok'}>{bs(Number(cot.total) - pagado)} Bs</dd></div>
        </dl>
      </section>

      <section className="hoja-seccion">
        <h2>{cot.tipo_pago === 'contado' ? 'Pago único' : 'Plan de pagos'}</h2>
        {cot.estado === 'pendiente' ? <p className="aviso-vacio">Al aprobar la cotización se genera {cot.tipo_pago === 'contado' ? 'el pago' : `el plan de ${cot.nro_cuotas} cuotas`}.</p>
          : cot.estado === 'rechazada' ? <p className="aviso-vacio">Cotización rechazada.</p>
          : <TablaCuotas cuotas={cot.cuotas ?? []} recargar={cargar} pagable={cot.estado === 'aprobada'} propia={cot.cliente_id === usuario?.id} />}
      </section>

      {cot.estado !== 'pendiente' && cot.estado !== 'rechazada' && (
        <section className="hoja-seccion">
          <h2>Publicaciones</h2>
          {cot.bloqueo_publicar && <p className="aviso-bloqueo"><Lock /> {cot.bloqueo_publicar} Después se podrá subir el material y programar las publicaciones.</p>}
          <PublicacionesCotizacion id={cot.id} materiales={cot.materiales ?? []} habilitada={!!cot.habilitada} />
        </section>
      )}

      {cot.estado !== 'pendiente' && cot.estado !== 'rechazada' && (
        <section className="hoja-seccion">
          <h2>Material publicitario</h2>
          {(cot.materiales ?? []).length === 0 ? (
            <p className="aviso-vacio">Aún no se subió material.{cot.habilitada
              ? <> <Link className="enlace" to={`/panel/materiales?nuevo&cotizacion_id=${cot.id}`}>Subir material</Link></>
              : ' Se podrá subir cuando el contrato esté pagado (pago único o primera cuota).'}</p>
          ) : (
            <ul className="lista-simple">
              {cot.materiales!.map((m) => (
                <li key={String(m.id)}>
                  <a className="enlace" href={recurso(m.archivo)} target="_blank" rel="noreferrer">{String(m.titulo)}</a>
                  <Estado valor={String(m.estado)} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {cot.estado !== 'pendiente' && cot.estado !== 'rechazada' && <PautasContrato id={cot.id} />}
      </article>

      {confirmar && (
        <Confirmar texto={confirmar === 'aprobar' ? `¿Aprobar la cotización por ${bs(cot.total)} Bs? Se generará ${cot.tipo_pago === 'contado' ? 'el pago único' : `el plan de ${cot.nro_cuotas} cuotas`}.`
                       : '¿Rechazar esta cotización?'}
                   accion={confirmar === 'aprobar' ? 'Aprobar' : 'Rechazar'}
                   onSi={accion} onNo={() => setConfirmar(null)} />
      )}
    </section>
  );
}
