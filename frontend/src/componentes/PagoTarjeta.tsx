import { loadStripe, type Stripe, type StripeCardNumberElement, type StripeElementStyle } from '@stripe/stripe-js';
import { Lock } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../api/cliente';
import type { Pago } from '../api/tipos';
import { useAvisar } from '../contexto/avisos';
import { bs, Modal } from './comunes';

/**
 * Pago con tarjeta (Stripe). La tarjeta de arriba es solo la vista: cambia de color según la marca, ilumina el dato
 * que se está escribiendo y se da vuelta al escribir el CVC. Los campos de número, vencimiento y CVC son de Stripe
 * (Stripe Elements, en un iframe): los datos de la tarjeta van directo a Stripe y nunca pasan por nuestro servidor,
 * por eso en la vista el número se muestra con puntos.
 */

type Campo = 'numero' | 'vence' | 'cvc' | 'nombre' | null;
const MARCAS: Record<string, string> = { visa: 'VISA', mastercard: 'mastercard', amex: 'AMEX', discover: 'DISCOVER', diners: 'DINERS', jcb: 'JCB', unionpay: 'UnionPay' };

const stripes = new Map<string, Promise<Stripe | null>>();   // loadStripe una sola vez por clave
const cargarStripe = (clave: string) => {
  if (!stripes.has(clave)) stripes.set(clave, loadStripe(clave));
  return stripes.get(clave)!;
};

/** Los campos de Stripe están en un iframe: no heredan nuestro CSS, se les pasa el color y la letra del tema actual. */
function estiloStripe(): StripeElementStyle {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string) => css.getPropertyValue(n).trim();
  return {
    base: { color: v('--texto'), fontFamily: getComputedStyle(document.body).fontFamily, fontSize: '15px', '::placeholder': { color: v('--texto-tenue') } },
    invalid: { color: v('--rojo'), iconColor: v('--rojo') },
  };
}

export function ModalTarjeta({ pago, onCerrar }: { pago: Pago; onCerrar: () => void }) {
  const avisar = useAvisar();
  const [stripe, setStripe] = useState<Stripe | null>(null);
  const tarjeta = useRef<StripeCardNumberElement | null>(null);
  const numeroRef = useRef<HTMLDivElement>(null);
  const venceRef = useRef<HTMLDivElement>(null);
  const cvcRef = useRef<HTMLDivElement>(null);

  const [marca, setMarca] = useState('unknown');
  const [foco, setFoco] = useState<Campo>(null);
  const [nombre, setNombre] = useState('');
  const [listos, setListos] = useState({ numero: false, vence: false, cvc: false });
  const [error, setError] = useState('');
  const [fase, setFase] = useState<'cargando' | 'listo' | 'pagando' | 'pagado'>('cargando');

  // Monta los campos de Stripe una vez
  useEffect(() => {
    let vivo = true;
    const clave = pago.clave_publica;
    if (!clave) { setError('El pago con tarjeta no está configurado (falta STRIPE_KEY).'); return; }
    cargarStripe(clave).then((s) => {
      if (!vivo || !s || !numeroRef.current || !venceRef.current || !cvcRef.current) return;
      const fuente = document.querySelector<HTMLLinkElement>('link[href*="fonts.googleapis.com/css"]')?.href;
      const elementos = s.elements({ locale: 'es', fonts: fuente ? [{ cssSrc: fuente }] : [] });
      const style = estiloStripe();
      const numero = elementos.create('cardNumber', { style, showIcon: false, disableLink: true, placeholder: '1234 1234 1234 1234' });
      const vence = elementos.create('cardExpiry', { style, placeholder: 'MM / AA' });
      const cvc = elementos.create('cardCvc', { style, placeholder: '123' });
      numero.mount(numeroRef.current); vence.mount(venceRef.current); cvc.mount(cvcRef.current);
      // Los tres campos avisan lo mismo (foco, completo, error); el número además trae la marca
      type Cambio = { complete: boolean; error?: { message?: string }; brand?: string };
      const seguir = (campoStripe: unknown, campo: 'numero' | 'vence' | 'cvc') => {
        const el = campoStripe as { on: (evento: string, fn: (e: Cambio) => void) => void };
        el.on('focus', () => setFoco(campo));
        el.on('blur', () => setFoco((f) => (f === campo ? null : f)));
        el.on('change', (e) => {
          setListos((l) => ({ ...l, [campo]: e.complete }));
          setError(e.error?.message ?? '');
          if (campo === 'numero' && e.brand) setMarca(e.brand);
        });
      };
      seguir(numero, 'numero'); seguir(vence, 'vence'); seguir(cvc, 'cvc');
      tarjeta.current = numero;
      setStripe(s);
      setFase('listo');
    }).catch(() => vivo && setError('No se pudo cargar Stripe. Revise su conexión a internet.'));
    return () => { vivo = false; tarjeta.current?.unmount(); };
  }, [pago.clave_publica]);

  const pagar = async (e: FormEvent) => {
    e.preventDefault();
    if (!stripe || !tarjeta.current || !pago.client_secret) return;
    if (!nombre.trim()) { setError('Escriba el nombre del titular como figura en la tarjeta.'); return; }
    setFase('pagando'); setError('');
    const r = await stripe.confirmCardPayment(pago.client_secret, {
      payment_method: { card: tarjeta.current, billing_details: { name: nombre.trim() } },
    });
    if (r.error) { setError(r.error.message ?? 'La tarjeta fue rechazada.'); setFase('listo'); return; }
    // Stripe ya cobró: el servidor lo confirma consultando a Stripe (no se le cree al navegador)
    try {
      const p = await api.post<Pago>(`/pagos/${pago.id}/verificar`);
      if (p.estado !== 'pagado') throw new Error(p.aviso);
      setFase('pagado');
      window.setTimeout(() => { avisar('Pago recibido. La cuota quedó pagada.'); onCerrar(); }, 2400);
    } catch {
      avisar('Stripe cobró la tarjeta, pero falta confirmarlo. Recargue en unos segundos.', true);
      onCerrar();
    }
  };

  const n = pago.cuota?.cotizacion?.nro_cuotas ?? 1;
  const concepto = n > 1 ? `Cuota ${pago.cuota?.nro} de ${n}` : 'Pago único';
  const prueba = pago.clave_publica?.startsWith('pk_test');
  const completo = listos.numero && listos.vence && listos.cvc && nombre.trim() !== '';

  return (
    <Modal titulo={fase === 'pagado' ? 'Pago confirmado' : 'Pagar con tarjeta'} onCerrar={fase === 'pagando' ? () => {} : onCerrar} ancho="29rem">
      {fase === 'pagado' ? (
        <div className="pago-confirmado" role="status" aria-live="polite">
          <svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" /><path d="M15 27l7 7 15-16" /></svg>
          <strong>¡Listo! Pago recibido</strong>
          <span>{concepto} · {bs(pago.monto)} Bs</span>
        </div>
      ) : (
        <form className="pago-tarjeta" onSubmit={pagar} noValidate>
          {/* Vista de la tarjeta */}
          <div className={`tarjeta-3d marca-${marca}${foco === 'cvc' ? ' volteada' : ''}`} aria-hidden="true">
            <div className="tarjeta-cara tarjeta-frente">
              <div className="tarjeta-fila">
                <span className="tarjeta-chip" />
                <span className="tarjeta-marca">{MARCAS[marca] ?? ''}{marca === 'mastercard' && <i />}</span>
              </div>
              <div className={`tarjeta-numero${foco === 'numero' ? ' activo' : ''}${listos.numero ? ' listo' : ''}`}>
                {[0, 1, 2, 3].map((g) => <span key={g}>••••</span>)}
              </div>
              <div className="tarjeta-fila tarjeta-pie">
                <div className={foco === 'nombre' ? 'activo' : ''}><small>Titular</small><strong>{nombre.trim() || 'NOMBRE APELLIDO'}</strong></div>
                <div className={`tarjeta-vence${foco === 'vence' ? ' activo' : ''}`}><small>Vence</small><strong>{listos.vence ? '••/••' : 'MM/AA'}</strong></div>
              </div>
            </div>
            <div className="tarjeta-cara tarjeta-reverso">
              <span className="tarjeta-banda" />
              <div className="tarjeta-firma"><span /><strong className={listos.cvc ? 'listo' : ''}>{listos.cvc ? '•••' : 'CVC'}</strong></div>
              <span className="tarjeta-marca">{MARCAS[marca] ?? ''}{marca === 'mastercard' && <i />}</span>
            </div>
          </div>

          <p className="tarjeta-monto"><span>{concepto}</span><strong>{bs(pago.monto)} Bs</strong></p>

          <div className="campo">
            <label htmlFor="titular">Nombre del titular</label>
            <input id="titular" className="entrada" autoComplete="cc-name" value={nombre} maxLength={60}
                   onChange={(e) => setNombre(e.target.value.toUpperCase())} onFocus={() => setFoco('nombre')} onBlur={() => setFoco(null)} />
          </div>
          <div className="campo">
            <label>Número de tarjeta</label>
            <div ref={numeroRef} className={`entrada entrada-stripe${foco === 'numero' ? ' enfocada' : ''}`} />
          </div>
          <div className="tarjeta-dos">
            <div className="campo"><label>Vencimiento</label><div ref={venceRef} className={`entrada entrada-stripe${foco === 'vence' ? ' enfocada' : ''}`} /></div>
            <div className="campo"><label>CVC</label><div ref={cvcRef} className={`entrada entrada-stripe${foco === 'cvc' ? ' enfocada' : ''}`} /></div>
          </div>

          {error && <p className="error" role="alert">{error}</p>}
          {prueba && <p className="ayuda tarjeta-prueba">Modo prueba: use <strong>4242 4242 4242 4242</strong>, cualquier fecha futura y cualquier CVC.</p>}

          <button className="btn btn-registro btn-bloque" disabled={fase !== 'listo' || !completo}>
            {fase === 'pagando' ? <><span className="giro" /> Procesando…</> : <><Lock /> Pagar {bs(pago.monto)} Bs</>}
          </button>
          <p className="tarjeta-seguro"><Lock /> Pago seguro con Stripe: los datos de la tarjeta no se guardan en el sistema.</p>
        </form>
      )}
    </Modal>
  );
}
