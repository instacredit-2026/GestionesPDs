import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/AppShell';
import '@/styles/tokens.css';
import '@/styles/base.css';
import '@/styles/layout.css';
import '@/styles/components.css';
import '@/styles/extra.css';

export const metadata: Metadata = {
  title: 'Gestiones PD · Instacredit',
  description: 'Resumen de gestiones de las cuentas en PD',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <head>
        <link rel="icon" href="/marca/isotipo_full.png" />
        <link rel="preload" href="/fonts/InterTight-Bold.ttf" as="font" type="font/ttf" crossOrigin="" />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
