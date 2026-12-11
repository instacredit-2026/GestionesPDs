'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export interface UsuarioApp {
  id: string;
  email: string;
  /** Opcional: metadato "nombre" del usuario en Supabase Auth (User Metadata). */
  nombre: string | null;
}

interface EstadoSesion {
  cargando: boolean;
  sesion: Session | null;
  usuario: UsuarioApp | null;
  salir: () => Promise<void>;
}

const Contexto = createContext<EstadoSesion | null>(null);

const aUsuario = (s: Session): UsuarioApp => ({
  id: s.user.id,
  email: s.user.email ?? '',
  nombre: (s.user.user_metadata?.nombre as string | undefined) ?? null,
});

export function SesionProvider({ children }: { children: ReactNode }) {
  const [cargando, setCargando] = useState(true);
  const [sesion, setSesion] = useState<Session | null>(null);

  useEffect(() => {
    const sb = supabase;
    if (!sb) {
      setCargando(false); // sin configuración: el login muestra el aviso
      return;
    }
    let vigente = true;

    sb.auth.getSession().then(({ data }) => {
      if (!vigente) return;
      setSesion(data.session);
      setCargando(false);
    });

    // Sin llamadas a Supabase dentro del callback (puede bloquear el cliente): solo se actualiza el estado.
    const { data } = sb.auth.onAuthStateChange((evento, s) => {
      if (evento === 'INITIAL_SESSION' || !vigente) return;
      setSesion(s);
    });

    return () => {
      vigente = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const salir = async () => {
    await supabase?.auth.signOut();
  };

  return (
    <Contexto.Provider value={{ cargando, sesion, usuario: sesion ? aUsuario(sesion) : null, salir }}>
      {children}
    </Contexto.Provider>
  );
}

export function useSesion(): EstadoSesion {
  const c = useContext(Contexto);
  if (!c) throw new Error('useSesion() debe usarse dentro de <SesionProvider>');
  return c;
}
