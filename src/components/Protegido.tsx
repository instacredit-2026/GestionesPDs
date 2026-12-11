'use client';

import type { ReactNode } from 'react';
import { AppShell } from './AppShell';
import { Login } from './Login';
import { SesionProvider, useSesion } from '@/lib/sesion';

/** Sin sesión muestra el login; con sesión, la aplicación. Al cerrar sesión se desmonta y sus datos se pierden. */
export function Protegido({ children }: { children: ReactNode }) {
  return (
    <SesionProvider>
      <Puerta>{children}</Puerta>
    </SesionProvider>
  );
}

function Puerta({ children }: { children: ReactNode }) {
  const { cargando, sesion, aviso } = useSesion();
  if (cargando) {
    return (
      <div className="ic-login ic-login--cargando" role="status" aria-live="polite">
        <span className="ic-spinner" aria-hidden="true" />
        <span className="ic-sr-only">Cargando…</span>
      </div>
    );
  }
  return sesion ? <AppShell>{children}</AppShell> : <Login aviso={aviso} />;
}
