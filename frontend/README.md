# Frontend: Canal 11 TVU, publicidad (INF513, Proyecto 2)

React 19 + Vite + React Router. Consume la API Laravel de `../backend` (en desarrollo, Vite redirige `/api` al puerto 8011).

```bash
npm install
npm run dev      # http://localhost:5183 (el backend debe estar corriendo en el 8011)
npm run build
```

## Requisitos → dónde están

| Requisito | Archivo |
|---|---|
| Menú dinámico (BD) | `contexto/sesion.tsx` (GET /api/menu), `componentes/PanelLayout.tsx`, `componentes/SitioLayout.tsx` |
| Matriz de acceso | Tabla `rol_permiso` (backend). Los botones y las rutas usan `puede('modulo.accion')` |
| Bitácora | `paginas/panel/modulos.tsx` (módulo `bitacora`) |
| 3 temas, día/noche según la hora, tamaño de letra, contraste | `contexto/preferencias.ts`, `estilos/temas.css`, panel "Apariencia" en `componentes/comunes.tsx` |
| Validación en español | `componentes/Formulario.tsx` (errores por campo) y validación previa en Acceso y Perfil |
| Contador de visitas en el pie | `componentes/ContadorVisitas.tsx` |
| Estadísticas | `paginas/panel/Estadisticas.tsx` |
| Búsqueda en el encabezado | `componentes/SitioLayout.tsx` (BuscadorSitio) → `paginas/sitio/Buscar.tsx` |
| Pagos: pago único y plan de cuotas, por QR (PagoFácil) o efectivo | `paginas/panel/Cotizaciones.tsx` (TablaCuotas), `PlanPagos.tsx`, módulo `pagos` |

Diseño copiado de Eventos y adaptado: azul `#1747c8`, rojo `#d71920` y grises, sin degradados. Los efectos son paneles translúcidos. El logo está en `public/img/logo-tvu.webp` y los datos de contacto en `componentes/Logo.tsx`.
