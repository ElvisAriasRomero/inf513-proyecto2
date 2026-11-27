/** Catálogo público de servicios (para buscar se usa el buscador del encabezado). */
import { ArrowRight, Megaphone, Tv } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listarTodo } from '../../api/cliente';
import type { Servicio } from '../../api/tipos';
import { bs, Cargando } from '../../componentes/comunes';
import { useEnlaceCotizar } from './Home';

export function Servicios() {
  const [servicios, setServicios] = useState<Servicio[] | null>(null);
  const cotizar = useEnlaceCotizar();
  useEffect(() => { listarTodo<Servicio>('/servicios').then(setServicios).catch(() => setServicios([])); }, []);

  return (
    <main className="pagina-sitio pagina-ancha">
      <header className="seccion-encabezado">
        <span className="antetitulo">Servicios</span>
        <h1>Publicidad en Canal 11 TVU</h1>
        <p>Precios en bolivianos por unidad. Elige uno o varios y arma tu cotización.</p>
      </header>
      {servicios === null ? <Cargando /> : (
        <div className="servicios">
          {servicios.map((s) => (
            <article key={s.id} className="servicio">
              <span className="servicio-icono">{/tv|spot|vivo|transmis/i.test(s.nombre) ? <Tv /> : <Megaphone />}</span>
              <h3>{s.nombre}</h3>
              <p>{s.descripcion}</p>
              <p className="servicio-precio"><strong>{bs(s.precio)} Bs</strong></p>
              <Link to={cotizar(s.id)} className="servicio-enlace">Cotizar <ArrowRight size={14} /></Link>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
