import { NOMBRE, TELEFONO_VISIBLE } from '../../componentes/Logo';

/** Términos de uso y privacidad: página pública (/terminos) y contenido del modal del registro. */
export function TextoTerminos() {
  return (
    <div className="texto-legal">
      <p className="legal-fecha">Última actualización: noviembre de 2026</p>
      <h3>1. Quiénes somos</h3>
      <p>{NOMBRE} es el canal de TV universitario de la UAGRM. Este sitio permite cotizar publicidad en la señal abierta y en las redes del canal, pagarla y seguir sus publicaciones.</p>
      <h3>2. Cotizaciones y pagos</h3>
      <ul>
        <li>El precio de cada servicio queda fijo en la cotización. Al aprobarla se genera un pago único o un plan de cuotas mensuales.</li>
        <li>Los pagos con tarjeta se procesan con Stripe: los datos de la tarjeta van directo a Stripe y no se guardan en el sistema. Los pagos en efectivo los registra el canal en caja.</li>
        <li>De sus tarjetas y cuentas solo guardamos los últimos 4 dígitos; nunca el número completo.</li>
        <li>Una cuota sin pagar después de su fecha de vencimiento queda como vencida.</li>
      </ul>
      <h3>3. Material publicitario</h3>
      <p>El canal revisa el material antes de programarlo y puede rechazarlo si no cumple las normas de la universidad o de las redes.</p>
      <h3>4. Datos que recopilamos</h3>
      <ul>
        <li>Nombre, CI/NIT, correo y teléfono, que nos da al crear su cuenta.</li>
        <li>Sus cotizaciones, pagos, material y pautas.</li>
        <li>Registros de seguridad (bitácora): inicios de sesión aceptados y fallidos, recursos usados y dirección IP.</li>
      </ul>
      <h3>5. Sus derechos</h3>
      <p>Las contraseñas se guardan cifradas. Puede pedir acceder, corregir o eliminar sus datos llamando al {TELEFONO_VISIBLE}.</p>
    </div>
  );
}

export function Terminos() {
  return (
    <main className="pagina-sitio">
      <header className="seccion-encabezado">
        <span className="antetitulo">Legal</span>
        <h1>Términos de uso y privacidad</h1>
      </header>
      <div className="tarjeta"><TextoTerminos /></div>
    </main>
  );
}
