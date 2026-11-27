/** Dashboard del panel: el personal ve las estadísticas del negocio; el anunciante, sus cotizaciones, cuotas y pautas. */
import { ClipboardList, CreditCard, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, listar } from '../../api/cliente';
import type { Cotizacion, Paginado } from '../../api/tipos';
import { bs, Cargando, Estado, fecha, nombreCotizacion, rutaCotizacion } from '../../componentes/comunes';
import { useSesion } from '../../contexto/sesion';
import { Indicador, PanelNegocio } from './Estadisticas';

export function Inicio() {
  const { usuario, rol, puede } = useSesion();
  const [cotizaciones, setCotizaciones] = useState<Paginado<Cotizacion> | null>(null);
  const [plan, setPlan] = useState<Cotizacion[] | null>(null);
  const [negocio, setNegocio] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (puede('cotizaciones.ver')) listar<Cotizacion>('/cotizaciones').then(setCotizaciones).catch(() => undefined);
    if (puede('pagos.ver')) listar<Cotizacion>('/plan-pagos').then((d) => setPlan(d.data)).catch(() => setPlan([]));
    if (puede('estadisticas.negocio')) api.get<Record<string, unknown>>('/estadisticas/negocio').then(setNegocio).catch(() => undefined);
  }, [puede]);

  const cuotas = (plan ?? []).flatMap((c) => (c.cuotas ?? []).map((q) => ({ ...q, cotizacion: c }))).filter((q) => q.estado !== 'pagada');
  const deuda = cuotas.reduce((t, q) => t + Number(q.monto), 0);
  const verNegocio = puede('estadisticas.negocio');

  return (
    <section className="inicio-panel pagina-libre">
      <header className="encabezado-pagina">
        <div><h1>Dashboard</h1><p>Hola, {usuario?.nombres} ({rol}) · {verNegocio ? 'Estadísticas del negocio y lo que viene.' : 'Sus cotizaciones y pagos.'}</p></div>
      </header>

      {verNegocio ? (negocio ? <PanelNegocio d={negocio} /> : <Cargando />) : (
        <div className="indicadores">
          <Indicador titulo="Mis cotizaciones" valor={cotizaciones?.total ?? '…'} icono={ClipboardList} color="var(--marca)" />
          <Indicador titulo="Cuotas por pagar" valor={plan ? cuotas.length : '…'} icono={CreditCard} color="var(--ambar)" />
          <Indicador titulo="Saldo pendiente" valor={plan ? `${bs(deuda)} Bs` : '…'} icono={Wallet} color="var(--acento)" />
        </div>
      )}

      <div className="dashboard-cuerpo">
        {puede('pagos.ver') && (
          <div className="tarjeta tarjeta-lista">
            <h2>Próximas cuotas</h2>
            {plan === null ? <Cargando /> : cuotas.length === 0 ? <p className="aviso-vacio">No hay cuotas pendientes.</p> : (
              <ul className="lista-simple">
                {cuotas.slice(0, 8).map((q) => (
                  <li key={q.id}>
                    <div>
                      <Link className="enlace" to={`/panel/contratos/${q.cotizacion_id}`}>Contrato #{q.cotizacion_id} · {q.cotizacion.nro_cuotas === 1 ? 'pago único' : `cuota ${q.nro}`}</Link>
                      <small>Vence {fecha(q.vencimiento)}{q.cotizacion.cliente ? ` · ${q.cotizacion.cliente.nombres} ${q.cotizacion.cliente.apellidos}` : ''}</small>
                    </div>
                    <span className="lista-derecha"><strong>{bs(q.monto)} Bs</strong><Estado valor={q.estado} /></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {puede('cotizaciones.ver') && (
          <div className="tarjeta tarjeta-lista">
            <h2>Últimas cotizaciones</h2>
            {!cotizaciones ? <Cargando /> : cotizaciones.data.length === 0 ? (
              <p className="aviso-vacio">Aún no hay cotizaciones. {puede('cotizaciones.crear') && <Link className="enlace" to="/panel/cotizaciones/nueva">Cotizar ahora</Link>}</p>
            ) : (
              <ul className="lista-simple">
                {cotizaciones.data.slice(0, 6).map((c) => (
                  <li key={c.id}>
                    <div>
                      <Link className="enlace" to={rutaCotizacion(c)}>{nombreCotizacion(c)} · {c.cliente?.nombres} {c.cliente?.apellidos}</Link>
                      <small>{fecha(c.fecha)} · {bs(c.total)} Bs · {c.tipo_pago === 'contado' ? 'pago único' : `${c.nro_cuotas} cuotas`}</small>
                    </div>
                    <Estado valor={c.estado} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
