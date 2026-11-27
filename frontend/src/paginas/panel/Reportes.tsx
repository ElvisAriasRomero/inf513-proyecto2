/** Reportes con rango de fechas: se ven en pantalla, se imprimen (o guardan como PDF) y se exportan a CSV (Excel). */
import { Download, FileText, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, consulta, ErrorApi } from '../../api/cliente';
import { bs, Cargando, Estado, FiltroFechas } from '../../componentes/comunes';

interface Reporte { titulo: string; columnas: { clave: string; titulo: string }[]; filas: Record<string, string | number | null>[] }

const TIPOS: { clave: string; texto: string; ayuda: string }[] = [
  { clave: 'cotizaciones', texto: 'Cotizaciones', ayuda: 'Cotizaciones por fecha, con su forma de pago y estado.' },
  { clave: 'ingresos', texto: 'Ingresos cobrados', ayuda: 'Pagos confirmados (QR o efectivo) por fecha de pago.' },
  { clave: 'por_cobrar', texto: 'Cuotas por cobrar', ayuda: 'Cuotas pendientes y vencidas, con el teléfono del cliente.' },
  { clave: 'servicios', texto: 'Servicios vendidos', ayuda: 'Cantidad y monto de cada servicio en cotizaciones aprobadas.' },
  { clave: 'pautas', texto: 'Pautas y alcance', ayuda: 'Pautas programadas o publicadas con su última medición.' },
  { clave: 'accesos', texto: 'Inicios de sesión', ayuda: 'Logins aceptados y fallidos por usuario (bitácora).' },
  { clave: 'recursos', texto: 'Acciones más realizadas', ayuda: 'Lo que más hacen los usuarios en el sistema (bitácora).' },
];

/** Columnas de dinero: se muestran en Bs y se suman al pie. */
const esMonto = (titulo: string) => titulo.includes('(Bs)');
const esEstado = (clave: string) => clave === 'estado';

function exportarCsv(r: Reporte, desde: string, hasta: string) {
  const celda = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lineas = [r.columnas.map((c) => celda(c.titulo)).join(';'), ...r.filas.map((f) => r.columnas.map((c) => celda(f[c.clave])).join(';'))];
  // BOM para que Excel abra bien las tildes; ";" como separador (configuración regional de Bolivia)
  const blob = new Blob(['﻿' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${r.titulo.toLowerCase().replace(/\s+/g, '-')}${desde ? `_${desde}` : ''}${hasta ? `_${hasta}` : ''}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function Reportes() {
  const [tipo, setTipo] = useState('ingresos');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [reporte, setReporte] = useState<Reporte | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setReporte(null); setError('');
    api.get<Reporte>(`/reportes/${tipo}${consulta({ desde, hasta })}`).then(setReporte).catch((e: ErrorApi) => setError(e.message));
  }, [tipo, desde, hasta]);

  const info = TIPOS.find((t) => t.clave === tipo)!;
  const totales = reporte?.columnas.filter((c) => esMonto(c.titulo))
    .map((c) => [c.clave, reporte.filas.reduce((t, f) => t + Number(f[c.clave] ?? 0), 0)] as const);
  const periodo = desde || hasta ? `del ${desde || 'inicio'} al ${hasta || 'hoy'}` : 'de todo el período';

  return (
    <section className="pagina-libre reportes">
      <header className="encabezado-pagina">
        <div>
          <h1>Reportes</h1>
          <p>Elija el reporte y el rango de fechas. Puede imprimirlo, guardarlo como PDF o abrirlo en Excel.</p>
        </div>
        <div className="herramientas no-imprimir">
          <FiltroFechas titulo="Rango" desde={desde} hasta={hasta} onCambio={(d, h) => { setDesde(d); setHasta(h); }} />
          <button type="button" className="btn btn-secundario" disabled={!reporte?.filas.length} onClick={() => reporte && exportarCsv(reporte, desde, hasta)}>
            <Download /> Excel (CSV)
          </button>
          <button type="button" className="btn btn-registro" disabled={!reporte} onClick={() => window.print()}><Printer /> Imprimir / PDF</button>
        </div>
      </header>

      <div className="tipos-reporte no-imprimir" role="tablist" aria-label="Tipo de reporte">
        {TIPOS.map((t) => (
          <button key={t.clave} type="button" role="tab" aria-selected={tipo === t.clave} className={tipo === t.clave ? 'activo' : ''}
                  onClick={() => setTipo(t.clave)}>{t.texto}</button>
        ))}
      </div>

      <div className="tarjeta hoja-reporte">
        <div className="reporte-cabecera">
          <img src={`${import.meta.env.BASE_URL}img/logo-tvu.webp`} alt="" className="solo-imprimir" />
          <div>
            <h2><FileText /> {info.texto}</h2>
            <small>{info.ayuda} Período: {periodo}. Generado el {new Date().toLocaleString('es-BO', { dateStyle: 'medium', timeStyle: 'short' })}.</small>
          </div>
        </div>
        {error && <div className="alerta">{error}</div>}
        {!reporte && !error && <Cargando />}
        {reporte && (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead><tr>{reporte.columnas.map((c) => <th key={c.clave} className={esMonto(c.titulo) ? 'derecha' : undefined}>{c.titulo}</th>)}</tr></thead>
              <tbody>
                {reporte.filas.length === 0 && <tr><td colSpan={reporte.columnas.length} className="tabla-vacia">No hay datos en este período.</td></tr>}
                {reporte.filas.map((f, i) => (
                  <tr key={i}>
                    {reporte.columnas.map((c) => (
                      <td key={c.clave} data-titulo={c.titulo} className={esMonto(c.titulo) ? 'derecha' : undefined}>
                        {esEstado(c.clave) ? <Estado valor={String(f[c.clave])} /> : esMonto(c.titulo) ? bs(Number(f[c.clave] ?? 0)) : (f[c.clave] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {reporte.filas.length > 0 && (
                <tfoot>
                  <tr>
                    {reporte.columnas.map((c, i) => {
                      const total = totales?.find(([k]) => k === c.clave);
                      return <td key={c.clave} className={total ? 'derecha' : undefined}>{total ? <strong>{bs(total[1])}</strong> : i === 0 ? <strong>Total · {reporte.filas.length} filas</strong> : ''}</td>;
                    })}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
