import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Cargando } from './componentes/comunes';
import { SitioLayout } from './componentes/SitioLayout';
import { ProveedorAvisos } from './contexto/avisos';
import { ProveedorSesion, useSesion } from './contexto/sesion';
import { Home } from './paginas/sitio/Home';

// El inicio carga de inmediato; el resto se descarga solo al entrar (el visitante no baja el panel)
const RutasPanel = lazy(() => import('./RutasPanel'));
const Acceso = lazy(() => import('./paginas/sitio/Acceso').then((x) => ({ default: x.Acceso })));
const Servicios = lazy(() => import('./paginas/sitio/Servicios').then((x) => ({ default: x.Servicios })));
const Buscar = lazy(() => import('./paginas/sitio/Buscar').then((x) => ({ default: x.Buscar })));
const Terminos = lazy(() => import('./paginas/sitio/Terminos').then((x) => ({ default: x.Terminos })));

const conCarga = (pagina: ReactNode) => <Suspense fallback={<Cargando />}>{pagina}</Suspense>;

function ConSesion({ children }: { children: ReactNode }) {
  return useSesion().usuario ? children : <Navigate to="/ingresar" replace />;
}

export function App() {
  return (
    <ProveedorSesion>
      <ProveedorAvisos>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <Routes>
            <Route element={<SitioLayout />}>
              <Route index element={<Home />} />
              <Route path="servicios" element={conCarga(<Servicios />)} />
              <Route path="buscar" element={conCarga(<Buscar />)} />
              <Route path="terminos" element={conCarga(<Terminos />)} />
            </Route>
            {/* Una sola pantalla para las dos rutas: así la pestaña se desliza sin recargar */}
            <Route element={conCarga(<Acceso />)}>
              <Route path="ingresar" />
              <Route path="registro" />
            </Route>
            <Route path="panel/*" element={<ConSesion>{conCarga(<RutasPanel />)}</ConSesion>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ProveedorAvisos>
    </ProveedorSesion>
  );
}
