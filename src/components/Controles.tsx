'use client';

import { fechaPromesaFin } from '@/lib/calculos';
import { formatoFecha } from '@/lib/fechas';
import { useDatos } from './DatosProvider';

/** Filtro por fecha de gestión (Fecha Actividad): un día con su listado de cuentas y sus gestiones. */
export function SelectorFecha() {
  const d = useDatos();
  return (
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
  );
}

/** Parámetros editables (equivalen a las celdas PARAM_* del Excel): todo se recalcula al cambiarlos. */
export function PanelParametros() {
  const { parametros: p, setParametros, errorCalculo } = useDatos();
  const set = (cambios: Partial<typeof p>) => setParametros({ ...p, ...cambios });
  return (
    <details className="ic-card ic-parametros">
      <summary>
        Parámetros · corte ≤ {formatoFecha(p.fechaLimiteCorte)} · promesas del {formatoFecha(p.fechaPromesa)} al{' '}
        {p.fechaPromesa ? formatoFecha(fechaPromesaFin(p)) : ''} · umbral {Math.round(p.umbralPagos * 100)} %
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
        <div className="ic-field ic-field--full">
          <input
            id="p-umbral"
            type="number"
            min={0}
            step={5}
            className="ic-input"
            placeholder=" "
            value={Math.round(p.umbralPagos * 100)}
            onChange={(e) => e.target.value !== '' && set({ umbralPagos: Number(e.target.value) / 100 })}
          />
          <label className="ic-field__label" htmlFor="p-umbral">
            Umbral de pagos (%)
          </label>
          <span className="ic-field__hint">Cumple si Pagos ≥ umbral</span>
        </div>
        <div className={`ic-field ic-field--full${errorCalculo ? ' ic-field--error' : ''}`}>
          <input
            id="p-patron"
            className="ic-input"
            placeholder=" "
            value={p.patronCorreo}
            onChange={(e) => set({ patronCorreo: e.target.value })}
          />
          <label className="ic-field__label" htmlFor="p-patron">
            Patrón de correo
          </label>
          <span className="ic-field__hint">{errorCalculo ?? 'Expresión regular buscada en Comentarios'}</span>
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
  return d.configurado && !d.error && !d.cargando && d.calculo !== null;
}
