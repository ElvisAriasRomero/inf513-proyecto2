import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

interface Aviso { id: number; texto: string; error: boolean }
type Avisar = (texto: string, error?: boolean) => void;

const Contexto = createContext<Avisar>(() => undefined);

/** Notificaciones breves en la esquina inferior derecha. */
export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);

  const avisar = useCallback<Avisar>((texto, error = false) => {
    const id = Date.now() + Math.random();
    setAvisos((a) => [...a, { id, texto, error }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 4000);
  }, []);

  return (
    <Contexto.Provider value={avisar}>
      {children}
      <div className="avisos" role="status" aria-live="polite">
        {avisos.map((a) => <div key={a.id} className={`aviso${a.error ? ' error' : ''}`}>{a.texto}</div>)}
      </div>
    </Contexto.Provider>
  );
}

export const useAvisar = () => useContext(Contexto);
