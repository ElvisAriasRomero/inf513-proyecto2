import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './estilos/variables.css';
import './estilos/temas.css';
import './estilos/base.css';
import './estilos/componentes.css';
import './estilos/panel.css';
import './estilos/sitio.css';
import './estilos/acceso.css';
import './estilos/perfil.css';
import './estilos/tvu.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
