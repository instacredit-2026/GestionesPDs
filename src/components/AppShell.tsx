'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { DatosProvider } from './DatosProvider';
import { asset } from '@/lib/ruta';
import { useSesion } from '@/lib/sesion';

const MENU = [
  { href: '/', texto: 'Resumen', icono: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z' },
  {
    href: '/cuentas/',
    texto: 'Cuentas',
    icono: 'M3 5h18v2H3zm0 6h18v2H3zm0 6h18v2H3z',
  },
  {
    href: '/gestiones/',
    texto: 'Gestiones',
    icono: 'M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM6 9h12v2H6zm8 5H6v-2h8zm4-6H6V6h12z',
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const ruta = usePathname();
  const [colapsado, setColapsado] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const { usuario, salir } = useSesion();
  const [saliendo, setSaliendo] = useState(false);
  async function cerrarSesion() {
    setSaliendo(true);
    try {
      await salir(); // Protegido vuelve al login y la aplicación se desmonta
    } finally {
      setSaliendo(false);
    }
  }
  const activo = (href: string) => (href === '/' ? ruta === '/' : ruta.startsWith(href.replace(/\/$/, '')));

  function alternarMenu() {
    if (window.matchMedia('(max-width: 991.98px)').matches) setAbierto((a) => !a);
    else setColapsado((c) => !c);
  }

  return (
    <div className={`ic-app${colapsado ? ' ic-app--collapsed' : ''}${abierto ? ' ic-app--nav-open' : ''}`}>
      <header className="ic-header">
        <Link href="/" className="ic-header__brand" aria-label="Gestiones PD · Inicio">
          {/* eslint-disable-next-line @next/next/no-img-element -- sitio estático, imagen local */}
          <img src={asset('/marca/logo_claro.png')} alt="Instacredit" />
          <span className="ic-header__app">Gestiones PD</span>
        </Link>
        <button
          className="ic-icon-btn"
          type="button"
          onClick={alternarMenu}
          aria-label="Mostrar u ocultar menú"
          aria-expanded={!colapsado}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z" />
          </svg>
        </button>
        <div className="ic-header__spacer" />
        <span className="ic-header__slogan">¡Apoyándote siempre!</span>
        {usuario && (
          <div className="ic-header__user">
            <span className="ic-header__email" title={usuario.email}>
              {usuario.nombre || usuario.email}
            </span>
            <button
              type="button"
              className="ic-icon-btn"
              onClick={cerrarSesion}
              disabled={saliendo}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M10.09 15.59 11.5 17l5-5-5-5-1.41 1.41L12.67 11H3v2h9.67l-2.58 2.59zM19 3H5c-1.11 0-2 .9-2 2v4h2V5h14v14H5v-4H3v4c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z" />
              </svg>
            </button>
          </div>
        )}
      </header>

      <aside className="ic-sidebar" aria-label="Navegación principal">
        <nav>
          <p className="ic-nav__titulo">Cobros · cuentas en PD</p>
          <ul className="ic-nav">
            {MENU.map((m) => (
              <li key={m.href}>
                <Link
                  href={m.href}
                  className={`ic-nav__item${activo(m.href) ? ' ic-nav__item--active' : ''}`}
                  aria-current={activo(m.href) ? 'page' : undefined}
                  onClick={() => setAbierto(false)}
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d={m.icono} />
                  </svg>
                  {m.texto}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ic-sidebar__mascota" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset('/marca/prestamito_senalando.png')} alt="" />
          <p>Cada gestión Impacta Vidas</p>
        </div>
      </aside>
      <div className="ic-overlay" onClick={() => setAbierto(false)} />

      <main className="ic-main">
        <div className="ic-container">
          <DatosProvider>{children}</DatosProvider>
        </div>
        <footer className="ic-footer">
          <span>Gestiones PD · cuentas en PD y gestiones de cobro</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset('/marca/logo_claro.png')} alt="Instacredit" />
          <span className="ic-footer__slogan">© {new Date().getFullYear()} · ¡Apoyándote siempre!</span>
        </footer>
      </main>
    </div>
  );
}
