import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// En desarrollo, /api va al backend Laravel (sin problemas de CORS).
// 127.0.0.1 y no "localhost": Node resuelve localhost como IPv6 (::1) y "php artisan serve" escucha en IPv4.
const BACKEND = 'http://127.0.0.1:8011';

// En el build, el sistema vive en www.tecnoweb.org.bo/inf513/grupo13sc/proyecto2/ (en desarrollo, en la raíz)
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/inf513/grupo13sc/proyecto2/' : '/',
  plugins: [react()],
  server: {
    // Siempre en el 5183 (backend en el 8011): si está ocupado, Vite avisa en vez de saltar a otro puerto
    port: 5183,
    strictPort: true,
    proxy: { '/api': BACKEND, '/storage': BACKEND },   // /storage: archivos subidos (material publicitario)
  },
}));
