import type { ReactNode } from 'react';
import { asset } from '@/lib/ruta';

type Mascota = 'prestamito_calculadora' | 'prestamito_leyendo' | 'prestamito_pensando' | 'prestamito_senalando';

/**
 * Banner de página con la identidad Instacredit: fondo navy, hilo verde, título en Inter Tight
 * y Prestamito como acento. `children` va a la derecha del texto (botones de acción).
 */
export function Hero({
  etiqueta,
  titulo,
  bajada,
  mascota,
  children,
}: {
  etiqueta: string;
  titulo: string;
  bajada?: ReactNode;
  mascota: Mascota;
  children?: ReactNode;
}) {
  return (
    <header className="ic-hero">
      <div className="ic-hero__texto">
        <span className="ic-hero__etiqueta">{etiqueta}</span>
        <h1 className="ic-hero__titulo">{titulo}</h1>
        {bajada && <p className="ic-hero__bajada">{bajada}</p>}
        {children && <div className="ic-hero__acciones">{children}</div>}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- sitio estático, imagen local */}
      <img className="ic-hero__mascota" src={asset(`/marca/${mascota}.png`)} alt="" aria-hidden="true" />
    </header>
  );
}
