/** Tipos de la API (backend Laravel en ../backend). */

export interface Usuario {
  id: number;
  rol_id: number;
  rol: { id: number; nombre: string };
  nombres: string;
  apellidos: string;
  ci_nit: string | null;
  email: string;
  telefono: string | null;
  estado: boolean;
  created_at: string;
}

export interface Sesion {
  token: string;
  usuario: Usuario;
  permisos: string[];
}

/** Paginación de Laravel (paginate()). */
export interface Paginado<T> {
  data: T[];
  total: number;
  per_page: number;
  current_page: number;
  last_page: number;
}

export type Registro = Record<string, unknown> & { id?: number };

export interface OpcionMenu {
  id: number;
  titulo: string;
  ruta: string | null;
  icono: string | null;
  hijos: { id: number; titulo: string; ruta: string | null; icono: string | null }[];
}

export interface Servicio { id: number; nombre: string; descripcion: string | null; precio: string; estado: boolean }

export interface Cuota {
  id: number; cotizacion_id: number; nro: number; monto: string; vencimiento: string;
  estado: 'pendiente' | 'pagada' | 'vencida'; pagos?: Pago[];
}

export interface Pago {
  id: number; cuota_id: number; metodo: string; monto: string; pedido: string; estado: 'pendiente' | 'pagado' | 'anulado';
  nro_transaccion: string | null; pagado_en: string | null; created_at: string;
  client_secret?: string;   // solo al iniciar el pago con tarjeta: con esto el navegador le paga a Stripe
  clave_publica?: string;   // clave pública de Stripe (pk_...)
  aviso?: string;           // lo que respondió Stripe al verificar
  cuota?: { nro: number; cotizacion?: { nro_cuotas: number } };
}

export interface Cotizacion {
  id: number; cliente_id: number; fecha: string; total: string; tipo_pago: 'contado' | 'cuotas'; nro_cuotas: number;
  estado: 'pendiente' | 'aprobada' | 'pagada' | 'rechazada';
  cliente?: { id: number; nombres: string; apellidos: string; email?: string };
  detalles?: { id: number; servicio_id: number; cantidad: number; precio_unitario: string; subtotal: string; servicio: { id: number; nombre: string } }[];
  cuotas?: Cuota[];
  materiales?: Registro[];
  habilitada?: boolean;              // ya pagó (pago único o 1.ª cuota): puede subir material y programar
  bloqueo_publicar?: string | null;  // por qué todavía no
}
