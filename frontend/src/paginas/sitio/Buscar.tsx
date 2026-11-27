/** Resultados del buscador del encabezado (requisito 9). */
import { ArrowRight, ClipboardList, Megaphone, PlayCircle, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, consulta, ErrorApi } from '../../api/cliente';
import type { Registro } from '../../api/tipos';
import { bs, Cargando, Estado, fecha, nombreCotizacion, rutaCotizacion } from '../../componentes/comunes';
import { useEnlaceCotizar } from './Home';

interface Resultados { servicios: Registro[]; cuentas: Registro[]; publicaciones: Registro[]; cotizaciones?: Registro[] }

/** Resalta el texto buscado dentro de un resultado. */
function Resaltar({ texto, q }: { texto: string; q: string }) {
  const i = texto.toLowerCase().indexOf(q.toLowerCase());
  if (!q || i < 0) return <>{texto}</>;
  return <>{texto.slice(0, i)}<mark>{texto.slice(i, i + q.length)}</mark>{texto.slice(i + q.length)}</>;
}

export function Buscar() {
  const [parametros] = useSearchParams();
  const q = parametros.get('q') ?? '';
  const [datos, setDatos] = useState<Resultados | null>(null);
  const [error, setError] = useState('');
  const cotizar = useEnlaceCotizar();

  useEffect(() => {
    setDatos(null); setError('');
    api.get<Resultados>(`/buscar${consulta({ q })}`).then(setDatos).catch((e: ErrorApi) => setError(e.campos.q ?? e.message));
  }, [q]);

  const total = datos ? datos.servicios.length + datos.cuentas.length + datos.publicaciones.length + (datos.cotizaciones?.length ?? 0) : 0;

  return (
    <main className="pagina-sitio">
      <header className="seccion-encabezado">
        <span className="antetitulo">Búsqueda</span>
        <h1>“{q}”</h1>
        {datos && <p>{total === 0 ? 'No encontramos resultados. Pruebe con otra palabra (spot, reel, Facebook...).' : `${total} resultado${total === 1 ? '' : 's'}`}</p>}
      </header>
      {error && <div className="alerta">{error}</div>}
      {!datos && !error && <Cargando />}
      {datos && (
        <div className="resultados">
          {datos.servicios.length > 0 && (
            <section className="tarjeta">
              <h2><Megaphone /> Servicios</h2>
              <ul className="lista-simple">
                {datos.servicios.map((s) => (
                  <li key={String(s.id)}>
                    <div><strong><Resaltar texto={String(s.nombre)} q={q} /></strong><small><Resaltar texto={String(s.descripcion ?? '')} q={q} /></small></div>
                    <span className="lista-derecha"><strong>{bs(String(s.precio))} Bs</strong><Link className="enlace" to={cotizar(s.id as number)}>Cotizar <ArrowRight size={14} /></Link></span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {datos.cuentas.length > 0 && (
            <section className="tarjeta">
              <h2><Share2 /> Canales y redes</h2>
              <ul className="lista-simple">
                {datos.cuentas.map((c) => (
                  <li key={String(c.id)}>
                    <div><strong><Resaltar texto={String(c.nombre_cuenta)} q={q} /></strong><small>{String(c.red_social)}</small></div>
                    <a className="enlace" href={String(c.url)} target="_blank" rel="noreferrer">Abrir <ArrowRight size={14} /></a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {datos.publicaciones.length > 0 && (
            <section className="tarjeta">
              <h2><PlayCircle /> Publicaciones</h2>
              <ul className="lista-simple">
                {datos.publicaciones.map((p) => (
                  <li key={String(p.id)}>
                    <div><strong><Resaltar texto={String((p.material as Registro)?.titulo)} q={q} /></strong><small>{String((p.cuenta as Registro)?.red_social)} · {String(p.tipo)}</small></div>
                    <a className="enlace" href={String(p.url_publicacion)} target="_blank" rel="noreferrer">Ver <ArrowRight size={14} /></a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {(datos.cotizaciones?.length ?? 0) > 0 && (
            <section className="tarjeta">
              <h2><ClipboardList /> Cotizaciones</h2>
              <ul className="lista-simple">
                {datos.cotizaciones!.map((c) => {
                  const cli = c.cliente as Registro;
                  return (
                    <li key={String(c.id)}>
                      <div><Link className="enlace" to={rutaCotizacion(c)}>{nombreCotizacion(c)} · {String(cli?.nombres)} {String(cli?.apellidos)}</Link>
                        <small>{fecha(c.fecha as string)} · {bs(String(c.total))} Bs</small></div>
                      <Estado valor={String(c.estado)} />
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
