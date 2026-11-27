/** Rutas del panel (se descargan solo al entrar a /panel). Cada ruta exige su permiso de la matriz de acceso. */
import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PaginaCrud } from './componentes/PaginaCrud';
import { PanelLayout } from './componentes/PanelLayout';
import { useSesion } from './contexto/sesion';
import { CotizacionDetalle, CotizacionNueva } from './paginas/panel/Cotizaciones';
import { Inicio } from './paginas/panel/Inicio';
import * as m from './paginas/panel/modulos';
import { Perfil } from './paginas/panel/Perfil';
import { PlanPagos } from './paginas/panel/PlanPagos';
import { Reportes } from './paginas/panel/Reportes';

function Con({ permiso, children }: { permiso: string; children: ReactNode }) {
  return useSesion().puede(permiso) ? children : <Navigate to="/panel" replace />;
}

const MODULOS = {
  servicios: m.servicios, cuentas: m.cuentas, cotizaciones: m.cotizaciones, materiales: m.materiales, pautas: m.pautas,
  pagos: m.pagos, bitacora: m.bitacora, usuarios: m.usuarios, roles: m.roles, paginas: m.paginas,
};

export default function RutasPanel() {
  return (
    <Routes>
      <Route element={<PanelLayout />}>
        <Route index element={<Inicio />} />
        <Route path="perfil" element={<Perfil />} />
        <Route path="cotizaciones/nueva" element={<Con permiso="cotizaciones.crear"><CotizacionNueva /></Con>} />
        <Route path="cotizaciones/:id" element={<Con permiso="cotizaciones.ver"><CotizacionDetalle /></Con>} />
        <Route path="cotizaciones/:id/editar" element={<Con permiso="cotizaciones.editar"><CotizacionNueva /></Con>} />
        <Route path="contratos/:id" element={<Con permiso="cotizaciones.ver"><CotizacionDetalle /></Con>} />
        {/* La lista de contratos es la de cotizaciones (filtro Estado: Aprobada); el detalle sigue en /contratos/:id */}
        <Route path="contratos" element={<Navigate to="/panel/cotizaciones" replace />} />
        <Route path="plan-pagos" element={<Con permiso="pagos.ver"><PlanPagos /></Con>} />
        <Route path="reportes" element={<Con permiso="reportes.ver"><Reportes /></Con>} />
        {Object.entries(MODULOS).map(([ruta, modulo]) => (
          <Route key={ruta} path={ruta} element={<Con permiso={modulo.permisos.ver}><PaginaCrud key={ruta} modulo={modulo} /></Con>} />
        ))}
        <Route path="*" element={<Navigate to="/panel" replace />} />
      </Route>
    </Routes>
  );
}
