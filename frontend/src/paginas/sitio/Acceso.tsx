/** Acceso: Ingresar y Crear cuenta en una misma pantalla (pestañas animadas).
 *  ?volver=/panel/cotizaciones/nueva vuelve al cotizador después de entrar. */
import { ArrowLeft, BarChart3, ClipboardList, CreditCard, ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ErrorApi } from '../../api/cliente';
import type { Sesion } from '../../api/tipos';
import { AjustesVista, Modal } from '../../componentes/comunes';
import { CamposFormulario, type DefCampo, type Valores } from '../../componentes/Formulario';
import { claveValida, IndicadorClave } from '../../componentes/IndicadorClave';
import { Logo, NOMBRE } from '../../componentes/Logo';
import { useSesion } from '../../contexto/sesion';
import { TextoTerminos } from './Terminos';

const VENTAJAS = [
  { icono: ClipboardList, titulo: 'Cotizaciones', texto: 'Arma y aprueba tu campaña en TV y redes.' },
  { icono: CreditCard, titulo: 'Pagos', texto: 'Pago único o en cuotas, con tarjeta o en efectivo.' },
  { icono: BarChart3, titulo: 'Métricas', texto: 'Vistas y reacciones de cada publicación.' },
];

function Marco({ children }: { children: ReactNode }) {
  return (
    <div className="acceso">
      <aside className="acceso-lado" aria-hidden="false">
        <div className="aurora" aria-hidden="true"><span /><span /><span /></div>
        <div className="rejilla-puntos" aria-hidden="true" />
        <Link to="/" className="acceso-lado-logo" aria-label={`${NOMBRE}, inicio`}><Logo fondo="oscuro" /></Link>
        <div className="acceso-lado-texto">
          <p className="acceso-lado-ante">Portal de anunciantes</p>
          <h2>Tu publicidad y tus pagos, <span>en un solo lugar.</span></h2>
          <ul>
            {VENTAJAS.map((v, i) => (
              <li key={v.titulo} style={{ animationDelay: `${0.35 + i * 0.12}s` }}>
                <span className="acceso-lado-icono"><v.icono /></span>
                <span><strong>{v.titulo}</strong>{v.texto}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="acceso-lado-pie"><ShieldCheck size={14} /> Conexión segura · Tus datos solo los ves tú</p>
      </aside>

      <main className="acceso-principal">
        <div className="acceso-barra">
          <Link to="/" className="enlace volver"><ArrowLeft size={16} /> Volver al sitio</Link>
          <AjustesVista />
        </div>
        <div className="acceso-caja">
          <Link to="/" className="acceso-logo" aria-label={`${NOMBRE}, inicio`}><Logo /></Link>
          {children}
        </div>
      </main>
    </div>
  );
}

function useFormulario(inicial: Valores) {
  const [valores, setValores] = useState<Valores>(inicial);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const enviar = async (accion: () => Promise<void>, campos?: DefCampo[]) => {
    const locales = campos ? validar(campos, valores) : {};
    setErrores(locales); setError('');
    if (Object.keys(locales).length) return;
    setEnviando(true);
    try { await accion(); } catch (e) { setErrores((e as ErrorApi).campos); setError((e as ErrorApi).message); }
    finally { setEnviando(false); }
  };
  return { valores, errores, error, enviando, enviar, cambiar: (n: string, v: unknown) => setValores((x) => ({ ...x, [n]: v })) };
}

// ---------------------------------------------------------------------------
// Ingresar / Crear cuenta
// ---------------------------------------------------------------------------
const CAMPOS_LOGIN: DefCampo[] = [
  { nombre: 'email', etiqueta: 'Correo', tipo: 'email', ejemplo: 'juan.perez@gmail.com', requerido: true, ancho: true },
  { nombre: 'password', etiqueta: 'Contraseña', tipo: 'password', ejemplo: 'MiClave2026', requerido: true, ancho: true },
];

const CAMPOS_REGISTRO: DefCampo[] = [
  { nombre: 'nombres', etiqueta: 'Nombres', ejemplo: 'Juan Carlos', requerido: true },
  { nombre: 'apellidos', etiqueta: 'Apellidos', ejemplo: 'Pérez Vargas', requerido: true },
  { nombre: 'email', etiqueta: 'Correo', tipo: 'email', ejemplo: 'juan.perez@gmail.com', requerido: true, ancho: true },
  { nombre: 'ci_nit', etiqueta: 'CI/NIT', ejemplo: '7894561', requerido: true },
  { nombre: 'telefono', etiqueta: 'Teléfono / WhatsApp', tipo: 'tel', ejemplo: '70012345', requerido: true },
  { nombre: 'password', etiqueta: 'Contraseña', tipo: 'password', ejemplo: 'MiClave2026', requerido: true },
  { nombre: 'password_confirmation', etiqueta: 'Repita la contraseña', tipo: 'password', ejemplo: 'MiClave2026', requerido: true },
];

/** Validación en el navegador con los mismos mensajes en español que devuelve el backend. */
function validar(campos: DefCampo[], v: Valores): Record<string, string> {
  const e: Record<string, string> = {};
  for (const c of campos) if (c.requerido && !String(v[c.nombre] ?? '').trim()) e[c.nombre] = `El campo ${c.etiqueta.toLowerCase()} es obligatorio.`;
  const letras = /^[\p{L}\s]+$/u;
  if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v.email))) e.email = 'Escriba un correo válido, por ejemplo nombre@gmail.com.';
  if ('nombres' in v && v.nombres && !letras.test(String(v.nombres))) e.nombres = 'Los nombres solo pueden tener letras.';
  if ('apellidos' in v && v.apellidos && !letras.test(String(v.apellidos))) e.apellidos = 'Los apellidos solo pueden tener letras.';
  if ('ci_nit' in v && v.ci_nit && !/^\d{5,15}$/.test(String(v.ci_nit))) e.ci_nit = 'El CI/NIT debe tener entre 5 y 15 dígitos.';
  if ('telefono' in v && v.telefono && !/^\d{8}$/.test(String(v.telefono))) e.telefono = 'El teléfono debe tener 8 dígitos.';
  if ('password_confirmation' in v && v.password_confirmation !== v.password) e.password_confirmation = 'Las contraseñas no coinciden.';
  return e;
}

type Pestana = 'ingresar' | 'registro';

export function Acceso() {
  const { usuario } = useSesion();
  const { pathname, search } = useLocation();
  const navegar = useNavigate();
  const pestana: Pestana = pathname.startsWith('/registro') ? 'registro' : 'ingresar';
  const destino = useDestino();
  // Con sesión (también justo después de ingresar o registrarse) se va al destino: el panel o la reserva pendiente
  if (usuario) return <Navigate to={destino} replace />;

  const cambiar = (p: Pestana) => navegar(`${p === 'registro' ? '/registro' : '/ingresar'}${search}`, { replace: true });

  return (
    <Marco>
      <div className="pestanas" role="tablist" data-activa={pestana}>
        <span className="pestanas-indicador" aria-hidden="true" />
        <button type="button" role="tab" aria-selected={pestana === 'ingresar'} onClick={() => cambiar('ingresar')}>Ingresar</button>
        <button type="button" role="tab" aria-selected={pestana === 'registro'} onClick={() => cambiar('registro')}>Crear cuenta</button>
      </div>
      <div key={pestana} className="acceso-panel">
        {pestana === 'ingresar' ? <FormIngresar alRegistro={() => cambiar('registro')} /> : <FormRegistro alIngresar={() => cambiar('ingresar')} />}
      </div>
    </Marco>
  );
}

/** A dónde ir después de entrar: solo rutas internas (nada de ?volver=https://otro-sitio). */
function useDestino() {
  const volver = useSearchParams()[0].get('volver') ?? '';
  return volver.startsWith('/') && !volver.startsWith('//') ? volver : '/panel';
}

function FormIngresar({ alRegistro }: { alRegistro: () => void }) {
  const { iniciar } = useSesion();
  const f = useFormulario({ email: '', password: '' });
  return (
    <>
      <h1 className="acceso-titulo-solo">Bienvenido</h1>
      <form className="formulario" noValidate onSubmit={(e) => {
        e.preventDefault();
        f.enviar(async () => { iniciar(await api.post<Sesion>('/login', f.valores)); }, CAMPOS_LOGIN);
      }}>
        {f.error && <div className="alerta">{f.error}</div>}
        <CamposFormulario campos={CAMPOS_LOGIN} valores={f.valores} errores={f.errores} onCambio={f.cambiar} />
        <button type="submit" className="btn btn-principal btn-bloque btn-grande" disabled={f.enviando}>
          {f.enviando && <span className="giro" />}Ingresar
        </button>
        <p className="acceso-pie">¿Aún no tienes cuenta? <button type="button" className="enlace" onClick={alRegistro}>Créala aquí</button></p>
      </form>
    </>
  );
}

function FormRegistro({ alIngresar }: { alIngresar: () => void }) {
  const f = useFormulario({ nombres: '', apellidos: '', email: '', ci_nit: '', telefono: '', password: '', password_confirmation: '' });
  const [acepta, setAcepta] = useState(false);
  const [verTerminos, setVerTerminos] = useState(false);
  const { iniciar } = useSesion();

  return (
    <>
      <h1>Crea tu cuenta</h1>
      <p className="acceso-sub">Regístrate como anunciante para cotizar y pagar tu publicidad.</p>
      <form className="formulario" noValidate onSubmit={(e) => {
        e.preventDefault();
        f.enviar(async () => { iniciar(await api.post<Sesion>('/registro', f.valores)); }, CAMPOS_REGISTRO);
      }}>
        {f.error && <div className="alerta">{f.error}</div>}
        <CamposFormulario campos={CAMPOS_REGISTRO} valores={f.valores} errores={f.errores} onCambio={f.cambiar} />
        {String(f.valores.password) !== '' && (
          <IndicadorClave clave={String(f.valores.password)} confirmacion={String(f.valores.password_confirmation)} />
        )}
        <div className="campo">
          <label className="casilla terminos">
            <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} />
            <span>
              Acepto los{' '}
              <button type="button" className="enlace" onClick={() => setVerTerminos(true)}>términos de uso y la política de privacidad</button>
            </span>
          </label>
        </div>
        <button type="submit" className="btn btn-registro btn-bloque btn-grande" disabled={f.enviando || !acepta || !claveValida(String(f.valores.password), String(f.valores.password_confirmation))}>
          {f.enviando && <span className="giro" />}Registro
        </button>
        <p className="acceso-pie">¿Ya tienes cuenta? <button type="button" className="enlace" onClick={alIngresar}>Ingresar</button></p>
      </form>
      {verTerminos && (
        <Modal titulo="Términos de uso y política de privacidad" onCerrar={() => setVerTerminos(false)} ancho="42rem" pie={
          <div className="pie-formulario">
            <button type="button" className="btn btn-principal" onClick={() => { setAcepta(true); setVerTerminos(false); }}>Acepto</button>
          </div>
        }>
          <TextoTerminos />
        </Modal>
      )}
    </>
  );
}
