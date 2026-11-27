/** Mi perfil: tarjeta de presentación, datos personales y cambio de contraseña (PUT /perfil). */
import { CalendarClock, KeyRound, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { api, ErrorApi, guardarSesion, leerSesion } from '../../api/cliente';
import type { Usuario } from '../../api/tipos';
import { fecha } from '../../componentes/comunes';
import { CamposFormulario, type DefCampo, type Valores } from '../../componentes/Formulario';
import { claveValida, IndicadorClave } from '../../componentes/IndicadorClave';
import { useAvisar } from '../../contexto/avisos';
import { useSesion } from '../../contexto/sesion';

const CAMPOS_DATOS: DefCampo[] = [
  { nombre: 'nombres', etiqueta: 'Nombres', ejemplo: 'Juan Carlos', requerido: true },
  { nombre: 'apellidos', etiqueta: 'Apellidos', ejemplo: 'Pérez Vargas', requerido: true },
  { nombre: 'email', etiqueta: 'Correo', tipo: 'email', ejemplo: 'juan.perez@gmail.com', requerido: true, ancho: true },
  { nombre: 'ci_nit', etiqueta: 'CI/NIT', ejemplo: '7894561', requerido: true },
  { nombre: 'telefono', etiqueta: 'Teléfono', tipo: 'tel', ejemplo: '70012345', requerido: true },
];
const CAMPOS_CLAVE: DefCampo[] = [
  { nombre: 'password_actual', etiqueta: 'Contraseña actual', tipo: 'password', ejemplo: 'ClaveActual2026', requerido: true, ancho: true },
  { nombre: 'password', etiqueta: 'Contraseña nueva', tipo: 'password', ejemplo: 'NuevaClave2026', requerido: true },
  { nombre: 'password_confirmation', etiqueta: 'Repita la contraseña nueva', tipo: 'password', ejemplo: 'NuevaClave2026', requerido: true },
];

/** Validación en el navegador con los mismos mensajes que da el backend. */
function validarDatos(v: Valores): Record<string, string> {
  const e: Record<string, string> = {};
  const letras = /^[\p{L}\s]+$/u;
  if (!String(v.nombres ?? '').trim()) e.nombres = 'El campo nombres es obligatorio.'; else if (!letras.test(String(v.nombres))) e.nombres = 'Los nombres solo pueden tener letras.';
  if (!String(v.apellidos ?? '').trim()) e.apellidos = 'El campo apellidos es obligatorio.'; else if (!letras.test(String(v.apellidos))) e.apellidos = 'Los apellidos solo pueden tener letras.';
  if (!/^\S+@\S+\.\S+$/.test(String(v.email ?? ''))) e.email = 'Escriba un correo válido, por ejemplo nombre@gmail.com.';
  if (!/^\d{5,15}$/.test(String(v.ci_nit ?? ''))) e.ci_nit = 'CI/NIT debe tener entre 5 y 15 dígitos.';
  if (!/^\d{8}$/.test(String(v.telefono ?? ''))) e.telefono = 'Teléfono debe tener 8 dígitos.';
  return e;
}

export function Perfil() {
  const { usuario, rol } = useSesion();
  const avisar = useAvisar();
  const [datos, setDatos] = useState<Valores>(() => ({
    nombres: usuario?.nombres, apellidos: usuario?.apellidos, email: usuario?.email, ci_nit: usuario?.ci_nit ?? '', telefono: usuario?.telefono ?? '',
  }));
  const [clave, setClave] = useState<Valores>({ password_actual: '', password: '', password_confirmation: '' });
  const [errDatos, setErrDatos] = useState<Record<string, string>>({});
  const [errClave, setErrClave] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState<'' | 'datos' | 'clave'>('');

  if (!usuario) return null;
  const nombre = `${usuario.nombres} ${usuario.apellidos}`;
  const iniciales = nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

  const enviar = async (cuerpo: Valores, tipo: 'datos' | 'clave', setErr: (e: Record<string, string>) => void) => {
    setGuardando(tipo);
    try {
      const u = await api.put<Usuario>('/perfil', cuerpo);
      const actual = leerSesion();
      if (actual) guardarSesion({ ...actual, usuario: u });
      setErr({});
      avisar(tipo === 'datos' ? 'Sus datos se actualizaron.' : 'Contraseña actualizada.');
      if (tipo === 'clave') setClave({ password_actual: '', password: '', password_confirmation: '' });
    } catch (e) {
      setErr((e as ErrorApi).campos);
      avisar((e as ErrorApi).message, true);
    } finally { setGuardando(''); }
  };

  return (
    <section className="perfil">
      <header className="perfil-cabecera tarjeta">
        <div className="perfil-banda" aria-hidden="true" />
        <div className="perfil-identidad">
          <span className="perfil-avatar">{iniciales}</span>
          <div className="perfil-nombre"><h1>{nombre}</h1><p>{usuario.email}</p></div>
          <div className="perfil-etiquetas">
            <span className="perfil-rol"><ShieldCheck size={14} /> {rol}</span>
            <span className="perfil-rol perfil-desde"><CalendarClock size={14} /> Desde {fecha(usuario.created_at)}</span>
            <span className={`perfil-estado${usuario.estado ? '' : ' inactivo'}`}>{usuario.estado ? 'Cuenta activa' : 'Cuenta inactiva'}</span>
          </div>
        </div>
      </header>

      <div className="perfil-rejilla">
        <div className="perfil-columna">
          <form className="tarjeta formulario" noValidate onSubmit={(e) => {
            e.preventDefault();
            const v = validarDatos(datos);
            setErrDatos(v);
            if (!Object.keys(v).length) enviar(datos, 'datos', setErrDatos);
          }}>
            <h2>Mis datos</h2>
            <CamposFormulario campos={CAMPOS_DATOS} valores={datos} errores={errDatos} onCambio={(n, v) => setDatos((x) => ({ ...x, [n]: v }))} />
            <div className="pie-formulario">
              <button type="submit" className="btn btn-guardar" disabled={guardando === 'datos'}>{guardando === 'datos' && <span className="giro" />}Guardar cambios</button>
            </div>
          </form>
        </div>

        <form className="tarjeta formulario perfil-seguridad" noValidate onSubmit={(e) => {
          e.preventDefault();
          enviar({ ...datos, ...clave }, 'clave', setErrClave);
        }}>
          <div className="perfil-seguridad-titulo">
            <span className="perfil-dato-icono"><KeyRound /></span>
            <div><h2>Cambiar contraseña</h2><p className="perfil-ayuda">Mínimo 8 caracteres, con letras y números.</p></div>
          </div>
          <CamposFormulario campos={CAMPOS_CLAVE} valores={clave} errores={errClave} onCambio={(n, v) => setClave((x) => ({ ...x, [n]: v }))} />
          <IndicadorClave clave={String(clave.password)} confirmacion={String(clave.password_confirmation)} />
          <div className="pie-formulario">
            <button type="submit" className="btn btn-guardar"
                    disabled={!clave.password_actual || !claveValida(String(clave.password), String(clave.password_confirmation)) || guardando === 'clave'}>
              {guardando === 'clave' && <span className="giro" />}Actualizar contraseña
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
