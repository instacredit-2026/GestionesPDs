'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export interface UsuarioApp {
  id: string;
  email: string;
  /** Opcional: metadato "nombre" del usuario en Supabase Auth (User Metadata). */
  nombre: string | null;
}

/** Mensaje que muestra la pantalla de login: por qué se pide iniciar sesión. */
export interface Aviso {
  tipo: 'danger' | 'warning' | 'info';
  texto: string;
}

interface EstadoSesion {
  cargando: boolean;
  sesion: Session | null;
  usuario: UsuarioApp | null;
  aviso: Aviso | null;
  salir: () => Promise<void>;
  /** La sesión dejó de servir (p. ej. una lectura fue rechazada): la cierra y vuelve al login con un error. */
  expirar: () => void;
}

const Contexto = createContext<EstadoSesion | null>(null);

const SIN_SESION: Aviso = { tipo: 'warning', texto: 'No has iniciado sesión. Inicia sesión para ver Gestiones PD.' };
const EXPIRADA: Aviso = { tipo: 'danger', texto: 'Tu sesión expiró o ya no es válida. Inicia sesión de nuevo.' };
const CERRADA: Aviso = { tipo: 'info', texto: 'Cerraste sesión.' };

const aUsuario = (s: Session): UsuarioApp => ({
  id: s.user.id,
  email: s.user.email ?? '',
  nombre: (s.user.user_metadata?.nombre as string | undefined) ?? null,
});

export function SesionProvider({ children }: { children: ReactNode }) {
  const [cargando, setCargando] = useState(true);
  const [sesion, setSesion] = useState<Session | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  /** Motivo del próximo SIGNED_OUT (cierre voluntario o sesión rechazada); sin motivo, la sesión venció sola. */
  const motivoSalida = useRef<Aviso | null>(null);

  useEffect(() => {
    const sb = supabase;
    if (!sb) {
      setCargando(false); // sin configuración: el login muestra el aviso
      return;
    }
    let vigente = true;

    (async () => {
      const { data } = await sb.auth.getSession();
      let s = data.session;
      if (s) {
        // La sesión guardada en el navegador puede estar revocada (usuario borrado o bloqueado): se confirma con el servidor.
        const { error } = await sb.auth.getUser();
        if (error && error.status && error.status < 500) {
          await sb.auth.signOut({ scope: 'local' });
          s = null;
          if (vigente) setAviso(EXPIRADA);
        }
      } else if (vigente) {
        setAviso(SIN_SESION);
      }
      if (!vigente) return;
      setSesion(s);
      setCargando(false);
    })();

    // Sin llamadas a Supabase dentro del callback (puede bloquear el cliente): solo se actualiza el estado.
    const { data } = sb.auth.onAuthStateChange((evento, s) => {
      if (evento === 'INITIAL_SESSION' || !vigente) return;
      if (evento === 'SIGNED_IN') setAviso(null);
      if (evento === 'SIGNED_OUT') {
        setAviso(motivoSalida.current ?? EXPIRADA);
        motivoSalida.current = null;
      }
      setSesion(s);
    });

    return () => {
      vigente = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const cerrar = async (motivo: Aviso) => {
    if (!supabase) return;
    motivoSalida.current = motivo;
    // scope local: borra la sesión de este navegador aunque el servidor ya no la reconozca.
    await supabase.auth.signOut({ scope: motivo === CERRADA ? 'global' : 'local' }).catch(() => undefined);
    // Si no hubo evento SIGNED_OUT (sesión ya inexistente), se vuelve al login igual.
    setSesion(null);
    setAviso(motivo);
  };

  return (
    <Contexto.Provider
      value={{
        cargando,
        sesion,
        usuario: sesion ? aUsuario(sesion) : null,
        aviso,
        salir: () => cerrar(CERRADA),
        expirar: () => void cerrar(EXPIRADA),
      }}
    >
      {children}
    </Contexto.Provider>
  );
}

export function useSesion(): EstadoSesion {
  const c = useContext(Contexto);
  if (!c) throw new Error('useSesion() debe usarse dentro de <SesionProvider>');
  return c;
}
