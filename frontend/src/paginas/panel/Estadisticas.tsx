/** Estadísticas del negocio y de acceso (requisito 8). Gráficos con CSS/SVG, sin librerías. */
import { AlertTriangle, ClipboardList, Megaphone, ShieldAlert, Users, Wallet } from 'lucide-react';
import { useState, type ComponentType } from 'react';
import { bs } from '../../componentes/comunes';

type Fila = Record<string, string | number>;
const COLORES = ['var(--marca)', 'var(--acento)', 'var(--texto-tenue)', 'var(--verde)', 'var(--ambar)', 'var(--violeta)'];

export function Indicador({ titulo, valor, icono: Icono, color }: { titulo: string; valor: string | number; icono: ComponentType; color: string }) {
  return (
    <div className="tarjeta indicador" style={{ ['--c' as string]: color }}>
      <span className="icono"><Icono /></span>
      <div><span className="indicador-titulo">{titulo}</span><strong>{valor}</strong></div>
    </div>
  );
}

/** Barras horizontales: una fila por elemento, con el valor a la derecha. */
export function Barras({ titulo, filas, etiqueta, valor, formato = String, color = 'var(--marca)' }: {
  titulo: string; filas: Fila[]; etiqueta: string; valor: string; formato?: (n: number) => string; color?: string;
}) {
  const max = Math.max(...filas.map((f) => Number(f[valor])), 1);
  return (
    <div className="tarjeta grafico">
      <h2>{titulo}</h2>
      {filas.length === 0 ? <p className="aviso-vacio">Sin datos todavía.</p> : (
        <ul className="barras" role="list">
          {filas.map((f, i) => (
            <li key={i}>
              <span className="barras-etiqueta" title={String(f[etiqueta])}>{String(f[etiqueta] ?? '—')}</span>
              <span className="barras-pista"><span style={{ width: `${(Number(f[valor]) / max) * 100}%`, background: color }} /></span>
              <strong>{formato(Number(f[valor]))}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Dona por segmentos (colores planos, cortes netos). llena = torta completa (sin hueco), con el total debajo. */
function Dona({ titulo, filas, etiqueta, valor, nombres = {}, formato = String, llena = false }: {
  titulo: string; filas: Fila[]; etiqueta: string; valor: string; nombres?: Record<string, string>; formato?: (n: number) => string; llena?: boolean;
}) {
  const total = filas.reduce((t, f) => t + Number(f[valor]), 0);
  let acumulado = 0;
  const cortes = filas.map((f, i) => {
    const desde = (acumulado / total) * 100;
    acumulado += Number(f[valor]);
    return `${COLORES[i % COLORES.length]} ${desde}% ${(acumulado / total) * 100}%`;
  });
  return (
    <div className="tarjeta grafico">
      <h2>{titulo}</h2>
      {total === 0 ? <p className="aviso-vacio">Sin datos todavía.</p> : (
        <div className="torta-contenedor">
          <div className={`torta${llena ? ' torta-llena' : ''}`} role="img" aria-label={filas.map((f) => `${nombres[String(f[etiqueta])] ?? f[etiqueta]}: ${formato(Number(f[valor]))}`).join(', ')}
               style={{ background: `conic-gradient(${cortes.join(', ')})` }}>{!llena && <span>{formato(total)}</span>}</div>
          {llena && <strong className="torta-total">Total: {formato(total)}</strong>}
          <ul className="leyenda">
            {filas.map((f, i) => (
              <li key={i}><i style={{ background: COLORES[i % COLORES.length] }} />
                <div><strong>{nombres[String(f[etiqueta])] ?? String(f[etiqueta])}</strong><small>{formato(Number(f[valor]))} · {Math.round((Number(f[valor]) / total) * 100)} %</small></div></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ingresos: curva con área sombreada (color plano translúcido) y selector Día / Mes / Trimestre / Año
// ---------------------------------------------------------------------------
type Periodo = 'dia' | 'mes' | 'trimestre' | 'anio';
interface Punto { inicio: string; total: number; cantidad: number }

const PERIODOS: { clave: Periodo; texto: string; rango: string }[] = [
  { clave: 'dia', texto: 'Día', rango: 'últimos 14 días' },
  { clave: 'mes', texto: 'Mes', rango: 'últimos 12 meses' },
  { clave: 'trimestre', texto: 'Trimestre', rango: 'últimos 8 trimestres' },
  { clave: 'anio', texto: 'Año', rango: 'últimos 5 años' },
];

/** Curva suave que pasa por cada punto sin pasarse de largo (monótona, Fritsch–Carlson). Devuelve el `d` de un <path>. */
function curva(p: { x: number; y: number }[]) {
  if (p.length < 2) return '';
  const pendiente = p.slice(1).map((b, i) => (b.y - p[i].y) / (b.x - p[i].x));
  const tangente = p.map((_, i) => {
    if (i === 0) return pendiente[0];
    if (i === p.length - 1) return pendiente[i - 1];
    const [a, b] = [pendiente[i - 1], pendiente[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return p.slice(1).reduce((d, b, i) => {
    const a = p[i], h = (b.x - a.x) / 3;
    return `${d} C${a.x + h},${a.y + tangente[i] * h} ${b.x - h},${b.y - tangente[i + 1] * h} ${b.x},${b.y}`;
  }, `M${p[0].x},${p[0].y}`);
}

/** '2026-10-01' -> etiqueta corta según el período */
function etiqueta(inicio: string, periodo: Periodo) {
  const [a, m, d] = inicio.split('-').map(Number);
  const f = new Date(a, m - 1, d);
  if (periodo === 'dia') return f.toLocaleDateString('es-BO', { day: 'numeric', month: 'short' });
  if (periodo === 'mes') return f.toLocaleDateString('es-BO', { month: 'short', year: '2-digit' });
  if (periodo === 'trimestre') return `T${Math.floor((m - 1) / 3) + 1} ${String(a).slice(2)}`;
  return String(a);
}

function GraficoIngresos({ series }: { series: Record<Periodo, Punto[]> }) {
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const serie = series?.[periodo] ?? [];
  const maximo = Math.max(...serie.map((s) => Number(s.total)), 0);
  const total = serie.reduce((t, s) => t + Number(s.total), 0);
  const puntos = serie.map((s, i) => ({
    s,
    x: serie.length > 1 ? 3 + (i * 94) / (serie.length - 1) : 50,
    y: 8 + (1 - (maximo ? Number(s.total) / maximo : 0)) * 88,
  }));
  const rango = PERIODOS.find((p) => p.clave === periodo)!.rango;

  return (
    <div className="tarjeta grafico">
      <div className="grafico-cabecera">
        <div><h2>Ingresos</h2><small>{bs(total)} Bs en los {rango}</small></div>
        <div className="selector-periodo" role="tablist" aria-label="Período">
          {PERIODOS.map((p) => (
            <button key={p.clave} type="button" role="tab" aria-selected={periodo === p.clave}
                    className={periodo === p.clave ? 'activo' : ''} onClick={() => setPeriodo(p.clave)}>{p.texto}</button>
          ))}
        </div>
      </div>
      {serie.length === 0 ? <p className="aviso-vacio">Sin datos todavía.</p> : (
        <div className="linea-ventas" role="img" aria-label={`Ingresos de los ${rango}: ${bs(total)} Bs`}>
          <div className="linea-area">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {/* Sombreado bajo la curva: color plano translúcido (sin degradado) */}
              {puntos.length > 1 && <path d={`${curva(puntos)} L${puntos.at(-1)!.x},100 L${puntos[0].x},100 Z`} style={{ fill: 'var(--marca)', fillOpacity: .16 }} />}
              <path d={curva(puntos)} fill="none" style={{ stroke: 'var(--marca)' }} strokeWidth="2.5"
                    vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
            {puntos.map((p) => (
              <span key={p.s.inicio} className={`linea-punto${puntos.length === 1 ? ' solo' : ''}`} style={{ left: `${p.x}%`, top: `${p.y}%` }}
                    title={`${etiqueta(p.s.inicio, periodo)}: ${bs(p.s.total)} Bs (${p.s.cantidad} ${p.s.cantidad === 1 ? 'pago' : 'pagos'})`} />
            ))}
          </div>
          <div className="linea-etiquetas">
            {puntos.map((p) => <small key={p.s.inicio} style={{ left: `${p.x}%` }}>{etiqueta(p.s.inicio, periodo)}</small>)}
          </div>
        </div>
      )}
    </div>
  );
}

/** Estadísticas del negocio (requisito 8): indicadores y gráficos. Van en el Dashboard del personal. */
export function PanelNegocio({ d }: { d: Record<string, unknown> }) {
  const r = d.resumen as Record<string, number>;
  const f = (k: string) => (d[k] ?? []) as Fila[];
  return (
    <>
      <div className="indicadores">
        <Indicador titulo="Ingresos cobrados" valor={`${bs(r.ingresos)} Bs`} icono={Wallet} color="var(--verde)" />
        <Indicador titulo="Por cobrar" valor={`${bs(r.por_cobrar)} Bs`} icono={AlertTriangle} color="var(--acento)" />
        <Indicador titulo="Cotizaciones" valor={r.cotizaciones} icono={ClipboardList} color="var(--marca)" />
        <Indicador titulo="Anunciantes" valor={r.clientes} icono={Users} color="var(--marca)" />
        <Indicador titulo="Pautas publicadas" valor={r.pautas_publicadas} icono={Megaphone} color="var(--violeta)" />
        <Indicador titulo="Cuotas vencidas" valor={r.cuotas_vencidas} icono={ShieldAlert} color="var(--rojo)" />
      </div>
      <div className="rejilla-graficos">
        <div className="fila-par">
          <GraficoIngresos series={d.ingresos as Record<Periodo, Punto[]>} />
          <Barras titulo="Vistas por red (última medición)" filas={f('alcance_por_red')} etiqueta="red_social" valor="vistas" formato={(n) => n.toLocaleString('es-BO')} />
        </div>
        <Barras titulo="Servicios más vendidos" filas={f('servicios_mas_vendidos')} etiqueta="nombre" valor="cantidad" />
        <Dona titulo="Método de cobro" filas={f('ingresos_por_metodo')} etiqueta="metodo" valor="total" llena
              nombres={{ qr: 'QR (PagoFácil)', efectivo: 'Efectivo' }} formato={(n) => `${bs(n)} Bs`} />
        <Dona titulo="Pautas por canal" filas={f('pautas_por_red')} etiqueta="red_social" valor="cantidad" />
      </div>
    </>
  );
}
