'use client';

import { fechaPromesaFin } from '@/lib/calculos';
import { formatoFecha } from '@/lib/fechas';
import { fmtEntero } from '@/lib/resumen';
import { useDatos } from './DatosProvider';

/** Carteras de la barra de navegación: icono (Material), nombre y descripción corta. */
const CARTERAS = [
  {
    id: 'pd',
    texto: 'Cuentas en PD',
    detalle: 'Cobro de cuentas en mora',
    icono: 'M20 4H4c-1.11 0-1.99.89-1.99 2L2 18c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V6c0-1.11-.89-2-2-2zm0 14H4v-6h16v6zm0-10H4V6h16v2z',
  },
  {
    id: 'mob',
    texto: 'MOB de cosecha',
    detalle: 'Seguimiento por cosecha',
    icono: 'M16 6l2.29 2.29-4.88 4.88-4-4L2 16.59 3.41 18l6-6 4 4 6.3-6.29L22 12V6z',
  },
  {
    id: 'bienvenida',
    texto: 'Llamada de bienvenida',
    detalle: 'Formalizadas del mes',
    icono:
      'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z',
  },
] as const;

/** Barra de navegación de carteras: PD, MOB de una cosecha o llamada de bienvenida (cambia las tres pestañas). */
export function SelectorCartera() {
  const d = useDatos();
  if (!d.configurado) return null;
  return (
    <nav className="ic-carteras ic-mb-4" aria-label="Cartera">
      {CARTERAS.map((o) => {
        const activa = d.cartera === o.id;
        return (
          <button
            key={o.id}
            type="button"
            className={`ic-carteras__item ic-carteras__item--${o.id}${activa ? ' ic-carteras__item--activa' : ''}`}
            aria-pressed={activa}
            onClick={() => d.elegirCartera(o.id)}
          >
            <span className="ic-carteras__icono" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d={o.icono} />
              </svg>
            </span>
            <span className="ic-carteras__texto">
              <span className="ic-carteras__nombre">{o.texto}</span>
              <span className="ic-carteras__detalle">{o.detalle}</span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}

/**
 * Cartera (PD / MOB) y filtro por fecha de gestión (Fecha Actividad).
 * PD: un día con su listado de cuentas y sus gestiones. MOB: sin filtro de fecha, todas las gestiones juntas.
 */
export function SelectorFecha() {
  const d = useDatos();
  if (d.cartera === 'mob') return <SelectorFechaMob />;
  if (d.cartera === 'bienvenida') return <SelectorCartera />;
  return (
    <>
      <SelectorCartera />
      {d.dias.length > 0 && (
        <div className="ic-form-grid">
          <div className="ic-field ic-field--full ic-field--fecha">
            <select id="dia-gestion" className="ic-select" value={d.dia ?? ''} onChange={(e) => d.elegirDia(e.target.value)}>
              {d.dias.map((x) => (
                <option key={x.dia} value={x.dia}>
                  {formatoFecha(x.dia)}
                </option>
              ))}
            </select>
            <label className="ic-field__label" htmlFor="dia-gestion">
              Fecha de gestión
            </label>
            <span className="ic-field__hint">
              {fmtEntero(d.dias.find((x) => x.dia === d.dia)?.gestiones ?? 0)} gestiones ·{' '}
              {d.listado ? `${fmtEntero(d.listado.filas)} cuentas · ${d.listado.archivo}` : 'sin listado de cuentas para este día'}
            </span>
          </div>
        </div>
      )}
    </>
  );
}

function SelectorFechaMob() {
  const { mob } = useDatos();
  return (
    <>
      <SelectorCartera />
      {mob.listado && (
        <div className="ic-form-grid">
          {mob.etiquetas.length > 1 && (
            <div className="ic-field ic-field--full">
              <select id="mob-etiqueta" className="ic-select" value={mob.etiqueta ?? ''} onChange={(e) => mob.elegirEtiqueta(e.target.value)}>
                {mob.etiquetas.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
              <label className="ic-field__label" htmlFor="mob-etiqueta">
                MOB
              </label>
            </div>
          )}
          <div className="ic-mob-info">
            <p>
              <span className="ic-mob-info__etiqueta">Cosecha</span>
              <strong>{mob.cosechas.map((c) => formatoFecha(c)).join(', ') || '–'}</strong>
            </p>
            <p>
              <span className="ic-mob-info__etiqueta">Rango de gestiones</span>
              <strong>
                {mob.rango ? `${formatoFecha(mob.rango.desde)} al ${formatoFecha(mob.rango.hasta)}` : 'Sin gestiones'}
              </strong>
            </p>
          </div>
        </div>
      )}
    </>
  );
}

/** Hay datos de la cartera elegida (para mostrar los parámetros). */
export function useHayDatos(): boolean {
  const d = useDatos();
  if (d.cartera === 'bienvenida') return d.bienvenida.carga !== null;
  return d.cartera === 'mob' ? d.mob.listado !== null : d.dias.length > 0;
}

/**
 * Parámetros editables (equivalen a las celdas PARAM_* del Excel): todo se recalcula al cambiarlos.
 * El umbral de pagos y el patrón de correo NO se muestran ni se pueden cambiar: quedan fijos en los valores
 * de PARAMETROS_DEFECTO (src/lib/calculos.ts). MOB no tiene parámetros editables.
 */
export function PanelParametros() {
  const { parametros: p, setParametros, cartera } = useDatos();
  const set = (cambios: Partial<typeof p>) => setParametros({ ...p, ...cambios });
  if (cartera !== 'pd') return null;
  return (
    <details className="ic-card ic-parametros">
      <summary>
        Parámetros · corte ≤ {formatoFecha(p.fechaLimiteCorte)} · promesas del {formatoFecha(p.fechaPromesa)} al{' '}
        {p.fechaPromesa ? formatoFecha(fechaPromesaFin(p)) : ''}
      </summary>
      <div className="ic-form-grid ic-mt-4">
        <div className="ic-field ic-field--full">
          <input
            id="p-corte"
            type="date"
            className="ic-input"
            placeholder=" "
            value={p.fechaLimiteCorte}
            onChange={(e) => e.target.value && set({ fechaLimiteCorte: e.target.value })}
          />
          <label className="ic-field__label" htmlFor="p-corte">
            Fecha límite de corte
          </label>
          <span className="ic-field__hint">Cuentas con primera_cuota ≤ esta fecha</span>
        </div>
        <div className="ic-field ic-field--full">
          <input
            id="p-promesa"
            type="date"
            className="ic-input"
            placeholder=" "
            value={p.fechaPromesa}
            onChange={(e) => e.target.value && set({ fechaPromesa: e.target.value })}
          />
          <label className="ic-field__label" htmlFor="p-promesa">
            Promesas desde
          </label>
          <span className="ic-field__hint">Por defecto, la fecha de gestión elegida</span>
        </div>
        <div className="ic-field ic-field--full">
          <input
            id="p-dias"
            type="number"
            min={1}
            className="ic-input"
            placeholder=" "
            value={p.diasPromesa}
            onChange={(e) => Number(e.target.value) >= 1 && set({ diasPromesa: Math.floor(Number(e.target.value)) })}
          />
          <label className="ic-field__label" htmlFor="p-dias">
            Días de promesa
          </label>
          <span className="ic-field__hint">2 = el día y el siguiente</span>
        </div>
      </div>
    </details>
  );
}

/** Mensajes de estado (sin configurar, cargando, error, aviso). Devuelve true si se puede mostrar contenido. */
export function EstadoDatos() {
  const d = useDatos();
  if (!d.configurado) {
    return (
      <div className="ic-alert ic-alert--warning">
        Falta configurar Supabase: copie <code>.env.example</code> a <code>.env</code>, complete
        NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY y reinicie el sitio.
      </div>
    );
  }
  if (d.cartera === 'bienvenida') {
    const b = d.bienvenida;
    if (b.error) return <div className="ic-alert ic-alert--danger">{b.error}</div>;
    if (b.cargando || !b.leido) return <p className="ic-text-muted" aria-live="polite">Cargando llamada de bienvenida…</p>;
    if (!b.carga) {
      return (
        <div className="ic-alert ic-alert--info">
          Todavía no hay datos de llamada de bienvenida. Deje la bitácora de formalizadas y las gestiones de llamadas en{' '}
          <code>INPUT/Llamada Bienvenida</code> y ejecute <b>Carga Bienvenida</b> (o <code>npm run cargar:bienvenida</code>).
        </div>
      );
    }
    return null;
  }
  if (d.cartera === 'mob') {
    const m = d.mob;
    if (m.error) return <div className="ic-alert ic-alert--danger">{m.error}</div>;
    if (m.cargando) return <p className="ic-text-muted" aria-live="polite">Cargando datos MOB…</p>;
    if (!m.listado) {
      return (
        <div className="ic-alert ic-alert--info">
          Todavía no hay datos MOB. Deje los archivos MOB en la carpeta INPUT y ejecute <b>Carga MOB</b> (o{' '}
          <code>npm run cargar:mob</code>).
        </div>
      );
    }
    if (!m.archivoGestiones) return <div className="ic-alert ic-alert--warning ic-mb-4">No hay gestiones MOB cargadas: todas las cuentas figuran sin gestión.</div>;
    return null;
  }
  if (d.error) return <div className="ic-alert ic-alert--danger">{d.error}</div>;
  if (!d.cargando && !d.dias.length) {
    return (
      <div className="ic-alert ic-alert--info">
        Todavía no hay datos. Deje los archivos en la carpeta INPUT y ejecute <b>Carga con limpieza</b> (o <code>npm run cargar</code>).
      </div>
    );
  }
  return (
    <>
      {d.aviso && <div className="ic-alert ic-alert--warning ic-mb-4">{d.aviso}</div>}
      {d.cargando && <p className="ic-text-muted" aria-live="polite">Cargando datos…</p>}
    </>
  );
}

export function useListo(): boolean {
  const d = useDatos();
  if (d.cartera === 'bienvenida') return d.configurado && !d.bienvenida.error && !d.bienvenida.cargando && d.bienvenida.carga !== null;
  if (d.cartera === 'mob') return d.configurado && !d.mob.error && !d.mob.cargando && d.mob.calculo !== null;
  return d.configurado && !d.error && !d.cargando && d.calculo !== null;
}
