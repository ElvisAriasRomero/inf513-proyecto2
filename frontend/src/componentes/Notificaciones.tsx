/** Campanita del panel. Las notificaciones las calcula el backend (sin tabla propia); lo "no leído" se guarda en este
 *  navegador: la fecha de la última vez que se abrió la campanita. */
import { Bell, CheckCircle2, ClipboardList, FileImage, Megaphone, XCircle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/cliente';
import { useSesion } from '../contexto/sesion';

interface Notificacion { id: string; tipo: string; titulo: string; mensaje: string; enlace: string; fecha: string }

const ICONOS: Record<string, typeof Bell> = {
  cotizacion: ClipboardList, material: FileImage, aprobada: CheckCircle2, material_aprobado: CheckCircle2, material_rechazado: XCircle, publicada: Megaphone,
};

/** "hace 5 min", "hace 2 h", "hace 3 días" */
function hace(fecha: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(fecha).getTime()) / 60000));
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  if (min < 1440) return `hace ${Math.round(min / 60)} h`;
  const d = Math.round(min / 1440);
  return `hace ${d} ${d === 1 ? 'día' : 'días'}`;
}

export function Notificaciones() {
  const { usuario } = useSesion();
  const navegar = useNavigate();
  const clave = `tvu_notificaciones_vistas_${usuario?.id}`;
  const [lista, setLista] = useState<Notificacion[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [vistas, setVistas] = useState(() => { try { return localStorage.getItem(clave) ?? ''; } catch { return ''; } });
  const caja = useRef<HTMLDivElement>(null);

  const cargar = useCallback(() => { api.get<Notificacion[]>('/notificaciones').then(setLista).catch(() => undefined); }, []);
  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 60000);   // cada minuto
    return () => clearInterval(t);
  }, [cargar]);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc); };
  }, [abierto]);

  const esNueva = (n: Notificacion) => !vistas || new Date(n.fecha).getTime() > new Date(vistas).getTime();
  const nuevas = lista.filter(esNueva).length;

  const alternar = () => {
    if (abierto) return setAbierto(false);
    cargar();
    setAbierto(true);
    // Al abrir, todo lo que hay queda visto (se sigue marcando "nueva" mientras el panel esté abierto)
    const ahora = new Date().toISOString();
    try { localStorage.setItem(clave, ahora); } catch { /* sin almacenamiento: vuelven a contar al recargar */ }
    setTimeout(() => setVistas(ahora), 4000);
  };

  return (
    <div className="notificaciones" ref={caja}>
      <button type="button" className="boton-tema boton-campana" onClick={alternar} aria-expanded={abierto}
              title="Notificaciones" aria-label={nuevas ? `Notificaciones: ${nuevas} nuevas` : 'Notificaciones'}>
        <Bell />
        {nuevas > 0 && <span className="campana-contador">{nuevas > 9 ? '9+' : nuevas}</span>}
      </button>
      {abierto && (
        <div className="notificaciones-panel" role="dialog" aria-label="Notificaciones">
          <header><strong>Notificaciones</strong>{nuevas > 0 && <small>{nuevas} nuevas</small>}</header>
          {lista.length === 0 ? <p className="aviso-vacio">No hay notificaciones en los últimos 30 días.</p> : (
            <ul>
              {lista.map((n) => {
                const Icono = ICONOS[n.tipo] ?? Bell;
                return (
                  <li key={n.id}>
                    <button type="button" className={`notificacion tipo-${n.tipo}${esNueva(n) ? ' nueva' : ''}`}
                            onClick={() => { setAbierto(false); navegar(n.enlace); }}>
                      <span className="notificacion-icono"><Icono /></span>
                      <span className="notificacion-texto"><strong>{n.titulo}</strong><small>{n.mensaje}</small><em>{hace(n.fecha)}</em></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
