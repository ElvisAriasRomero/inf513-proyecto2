/** Plan de pagos: solo contratos en cuotas que aún deben algo. Al pagarse la última cuota pasan al historial de pagos. */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { consulta, listar } from '../../api/cliente';
import type { Cotizacion, Paginado } from '../../api/tipos';
import { bs, Buscador, Cargando, Estado, FiltroFechas, Paginacion } from '../../componentes/comunes';
import { useSesion } from '../../contexto/sesion';
import { TablaCuotas } from './Cotizaciones';

export function PlanPagos() {
  const { puede, usuario } = useSesion();
  const [pagina, setPagina] = useState(1);
  const [q, setQ] = useState('');
  const [rango, setRango] = useState({ desde: '', hasta: '' });
  const [datos, setDatos] = useState<Paginado<Cotizacion> | null>(null);
  const cargar = useCallback(() => {
    listar<Cotizacion>(`/plan-pagos${consulta({ page: pagina, q, ...rango })}`).then(setDatos).catch(() => undefined);
  }, [pagina, q, rango]);
  useEffect(() => { const t = setTimeout(cargar, q ? 300 : 0); return () => clearTimeout(t); }, [cargar, q]);
  const filtrando = q !== '' || rango.desde !== '' || rango.hasta !== '';

  return (
    <section className="pagina-libre">
      <header className="encabezado-pagina">
        <div>
          <h1>Plan de pagos</h1>
          <p>Contratos en cuotas con saldo pendiente. Al pagar la última cuota pasan al historial de pagos.</p>
        </div>
        <div className="herramientas">
          <FiltroFechas titulo="Vencimiento" desde={rango.desde} hasta={rango.hasta} onCambio={(desde, hasta) => { setRango({ desde, hasta }); setPagina(1); }} />
          <Buscador valor={q} ejemplo="Cliente o nro de contrato" onCambio={(v) => { setQ(v); setPagina(1); }} />
        </div>
      </header>
      {!datos ? <Cargando /> : datos.data.length === 0 ? (
        <div className="tarjeta"><p className="aviso-vacio">{filtrando ? 'Ningún plan coincide con la búsqueda.' : <>No hay planes de pago activos. Los pagos ya completados están en el <Link className="enlace" to="/panel/pagos">historial de pagos</Link>.{puede('cotizaciones.crear') && <> <Link className="enlace" to="/panel/cotizaciones/nueva">Cotizar publicidad</Link></>}</>}</p></div>
      ) : (
        <>
          {datos.data.map((c) => {
            const pagado = (c.cuotas ?? []).filter((q) => q.estado === 'pagada').reduce((t, q) => t + Number(q.monto), 0);
            const pct = Number(c.total) ? Math.round((pagado / Number(c.total)) * 100) : 0;
            return (
              <div key={c.id} className="tarjeta plan-cotizacion">
                <div className="plan-cabecera">
                  <div>
                    <Link className="enlace" to={`/panel/contratos/${c.id}`}><strong>Contrato #{c.id}</strong></Link>
                    <small> · {c.cliente?.nombres} {c.cliente?.apellidos} · {c.nro_cuotas} cuotas</small>
                  </div>
                  <Estado valor={c.estado} />
                </div>
                <div className="barra-progreso" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Pagado">
                  <span style={{ width: `${pct}%` }} />
                </div>
                <small className="ayuda">{bs(pagado)} de {bs(c.total)} Bs pagados ({pct} %)</small>
                <TablaCuotas cuotas={c.cuotas ?? []} recargar={cargar} pagable propia={c.cliente_id === usuario?.id} />
              </div>
            );
          })}
          <Paginacion pagina={pagina} total={datos.total} porPagina={datos.per_page} onCambio={setPagina} />
        </>
      )}
    </section>
  );
}
