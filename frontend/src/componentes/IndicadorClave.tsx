/** Fuerza de la contraseña y las 3 reglas que se marcan mientras se escribe (perfil y registro).
 *  Son las mismas que valida el backend (core/validadores.py). */
import { Check, X } from 'lucide-react';

const tieneLetrasYNumeros = (clave: string) => /[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(clave) && /\d/.test(clave);

function reglasClave(clave: string, confirmacion: string) {
  return [
    { texto: 'Al menos 8 caracteres', ok: clave.length >= 8 },
    { texto: 'Números y letras', ok: tieneLetrasYNumeros(clave) },
    { texto: 'Las contraseñas coinciden', ok: confirmacion !== '' && confirmacion === clave },
  ];
}

/** Barra: suma por largo, por mezclar letras y números, por mayúsculas y minúsculas y por símbolos. */
function puntaje(clave: string) {
  if (!clave) return 0;
  return [clave.length >= 8, tieneLetrasYNumeros(clave), /[a-z]/.test(clave) && /[A-Z]/.test(clave),
    /[^A-Za-z0-9]/.test(clave), clave.length >= 12].filter(Boolean).length;
}
const NIVELES = ['Muy débil', 'Débil', 'Aceptable', 'Buena', 'Fuerte'];

/** ¿Cumple las tres reglas? */
export function claveValida(clave: string, confirmacion: string): boolean {
  return reglasClave(clave, confirmacion).every((r) => r.ok);
}

export function IndicadorClave({ clave, confirmacion }: { clave: string; confirmacion: string }) {
  const puntos = puntaje(clave);
  return (
    <div className="indicador-clave">
      <div className="fuerza" aria-live="polite">
        <div className="fuerza-barras">
          {[0, 1, 2, 3, 4].map((i) => <span key={i} className={i < puntos ? `nivel-${puntos}` : ''} />)}
        </div>
        <small>{clave ? NIVELES[Math.max(0, puntos - 1)] : 'Escribe una contraseña'}</small>
      </div>
      <ul className="reglas">
        {reglasClave(clave, confirmacion).map((r) => (
          <li key={r.texto} className={r.ok ? 'ok' : ''}>{r.ok ? <Check /> : <X />} {r.texto}</li>
        ))}
      </ul>
    </div>
  );
}
