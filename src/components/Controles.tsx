'use client';

import { fechaPromesaFin } from '@/lib/calculos';
import { formatoFecha } from '@/lib/fechas';
import { useDatos } from './DatosProvider';

/** Cartera que muestran las pestañas: PD, MOB de una cosecha o llamada de bienvenida. */
export function SelectorCartera() {
  const d = useDatos();
  if (!d.configurado) return null;
  const opciones = [
    { id: 'pd', texto: 'Cuentas en PD' },
    { id: 'mob', texto: 'MOB de cosecha' },
    { id: 'bienvenida', texto: 'Llamada de bienvenida' },
  ] as const;
  return (
    <div className="ic-chips ic-mb-4" role="group" aria-label="Cartera">
      {opciones.map((o) => (
        <button
          key={o.id}
          type="button"
          className={`ic-btn ic-btn--sm ${d.cartera === o.id ? 'ic-btn--primary' : 'ic-btn--secondary'}`}
          aria-pressed={d.cartera === o.id}
          onClick={() => d.elegirCartera(o.id)}
        >
          {o.texto}
        </button>
      ))}
    </div>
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
          <div className="ic-field ic-field--full">
            <select id="dia-gestion" className="ic-select" value={d.dia ?? ''} onChange={(e) => d.elegirDia(e.target.value)}>
              {d.dias.map((x) => (
                <option key={x.dia} value={x.dia}>
                  {formatoFecha(x.dia)} · {x.gestiones} gestiones · {x.listado ? `${x.listado.filas} cuentas` : 'sin listado'}
                </option>
              ))}
            </select>
            <label className="ic-field__label" htmlFor="dia-gestion">
              Fecha de gestión
            </label>
            <span className="ic-field__hint">
              {d.listado ? `Listado de cuentas: ${d.listado.archivo}` : 'Sin listado de cuentas para este día'}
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
