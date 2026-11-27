/** Marca y datos de contacto del canal: cambiarlos aquí cambia todo el sitio. */
export const NOMBRE = 'Canal 11 TVU';
export const LEMA = 'UAGRM · Publicidad';
export const DESCRIPCION = 'Canal de TV Universitario de la Universidad Autónoma Gabriel René Moreno';
export const CIUDAD = 'Santa Cruz de la Sierra, Bolivia';
export const TELEFONO = '70935860';
export const TELEFONO_VISIBLE = '709 35860';

/** Redes del canal (las mismas que se registran en "Cuentas de redes"). */
export const REDES = {
  facebook: 'https://www.facebook.com/canal11tvuuagrm',
  instagram: 'https://www.instagram.com/canal11tvuuagrm',
  tiktok: 'https://www.tiktok.com/@canal11tvuuagrm',
  youtube: 'https://youtube.com/@canal11tvuuagrm',
};

export const DIRECCION = 'Ciudad Universitaria UAGRM, entre Av. Busch y Av. Hernando Sanabria';
export const UBICACION_MAPS = 'https://www.google.com/maps/search/?api=1&query=Canal+11+TV+Universitaria+UAGRM+Santa+Cruz';
export const COMO_LLEGAR = 'https://www.google.com/maps/dir/?api=1&destination=Canal+11+TV+Universitaria+UAGRM+Santa+Cruz';

export const enlaceWhatsapp = (mensaje = 'Hola Canal 11 TVU, quiero información para publicitar mi marca.') =>
  `https://wa.me/591${TELEFONO}?text=${encodeURIComponent(mensaje)}`;

/** Logo: escudo TVU + nombre. Compacto = solo el escudo (menú minimizado). */
export function Logo({ compacto = false, fondo = 'auto' }: { compacto?: boolean; fondo?: 'auto' | 'oscuro' }) {
  return (
    <span className={`logo logo-texto logo-${fondo}`} aria-label={`${NOMBRE} · ${LEMA}`}>
      <img className="logo-escudo" src={`${import.meta.env.BASE_URL}img/logo-tvu.webp`} alt="" width="40" height="45" />
      {!compacto && <span className="logo-nombre"><strong>{NOMBRE}</strong><small>{LEMA}</small></span>}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Íconos de marcas: SVG vectoriales a color en public/img/redes/ (de la carpeta logos-redes)
// ---------------------------------------------------------------------------
const Icono = ({ red }: { red: string }) => <img className="icono-red" src={`${import.meta.env.BASE_URL}img/redes/${red}.svg`} alt="" aria-hidden="true" width="24" height="24" />;

export const IconoFacebook = () => <Icono red="facebook" />;
export const IconoInstagram = () => <Icono red="instagram" />;
export const IconoTiktok = () => <Icono red="tiktok" />;
export const IconoYoutube = () => <Icono red="youtube" />;
export const IconoWhatsapp = () => <Icono red="whatsapp" />;

export const LISTA_REDES = [
  { nombre: 'Facebook', url: REDES.facebook, usuario: 'Canal 11 TVU - UAGRM', icono: IconoFacebook },
  { nombre: 'Instagram', url: REDES.instagram, usuario: '@canal11tvuuagrm', icono: IconoInstagram },
  { nombre: 'TikTok', url: REDES.tiktok, usuario: '@canal11tvuuagrm', icono: IconoTiktok },
  { nombre: 'YouTube', url: REDES.youtube, usuario: '@canal11tvuuagrm', icono: IconoYoutube },
];
