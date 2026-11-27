import { useEffect, useState } from 'react';

/** Público al que se adapta el diseño: cambia colores, tipografía y redondeos (estilos/temas.css). */
export type Estilo = 'ninos' | 'jovenes' | 'adultos';
/** auto = día de 7:00 a 18:59 y noche el resto, según la hora del equipo del visitante. */
export type Modo = 'auto' | 'claro' | 'oscuro';
export type Tamano = 'pequeno' | 'normal' | 'grande';
export type Contraste = 'normal' | 'alto';

const leer = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* modo privado: se aplica igual */ } };

const temaPorHora = () => { const h = new Date().getHours(); return h >= 7 && h < 19 ? 'claro' : 'oscuro'; };

/** Preferencias de vista. Se aplican como data-* en <html> (el script de index.html las pone antes de pintar). */
export function usePreferencias() {
  const raiz = document.documentElement;
  const [estilo, setEstilo] = useState<Estilo>((leer('tvu_estilo') as Estilo) || 'adultos');
  const [modo, setModo] = useState<Modo>((leer('tvu_modo') as Modo) || 'auto');
  const [tamano, setTamano] = useState<Tamano>((leer('tvu_tamano') as Tamano) || 'normal');
  const [contraste, setContraste] = useState<Contraste>((leer('tvu_contraste') as Contraste) || 'normal');
  const [, setReloj] = useState(0);

  // En automático se revisa cada minuto: al pasar las 19:00 la página cambia sola a noche
  useEffect(() => {
    if (modo !== 'auto') return;
    const id = setInterval(() => setReloj((x) => x + 1), 60000);
    return () => clearInterval(id);
  });

  const tema = modo === 'auto' ? temaPorHora() : modo;
  useEffect(() => {
    raiz.dataset.estilo = estilo;
    raiz.dataset.tema = tema;
    raiz.dataset.tamano = tamano;
    raiz.dataset.contraste = contraste;
  }, [raiz, estilo, tema, tamano, contraste]);

  return {
    estilo, modo, tema, tamano, contraste,
    setEstilo: (v: Estilo) => { setEstilo(v); guardar('tvu_estilo', v); },
    setModo: (v: Modo) => { setModo(v); guardar('tvu_modo', v); },
    setTamano: (v: Tamano) => { setTamano(v); guardar('tvu_tamano', v); },
    setContraste: (v: Contraste) => { setContraste(v); guardar('tvu_contraste', v); },
  };
}
