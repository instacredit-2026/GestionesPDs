import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Protegido } from '@/components/Protegido';
import { asset } from '@/lib/ruta';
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
        <link rel="icon" href={asset('/marca/isotipo_full.png')} />
      </head>
      <body>
        <Protegido>{children}</Protegido>
      </body>
    </html>
  );
}
