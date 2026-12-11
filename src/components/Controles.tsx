'use client';

import { fechaPromesaFin } from '@/lib/calculos';
import { formatoFecha } from '@/lib/fechas';
import { useDatos } from './DatosProvider';

/** Selector del listado y del archivo de gestiones. */
export function SelectorArchivos() {
  const d = useDatos();
  return (
    <div className="ic-form-grid">
      <div className="ic-field ic-field--full">
        <select
          id="listado"
          className="ic-select"
          value={d.listado?.id ?? ''}
          onChange={(e) => d.elegirListado(Number(e.target.value))}
        >
          {d.listados.map((l) => (
            <option key={l.id} value={l.id}>
              {formatoFecha(l.fecha_archivo)} · {l.filas} cuentas
            </option>
          ))}
        </select>
        <label className="ic-field__label" htmlFor="listado">
          Listado de cuentas en PD
        </label>
      </div>
      <div className="ic-field ic-field--full">
        <select
          id="archivo-gestiones"
          className="ic-select"
          value={d.archivoGestiones?.id ?? ''}
          onChange={(e) => d.elegirGestiones(Number(e.target.value))}
        >
          {!d.archivoGestiones && <option value="">(sin archivo de gestiones)</option>}
          {d.archivosGestiones.map((g) => (
            <option key={g.id} value={g.id}>
              {formatoFecha(g.fecha_archivo, true)} · {g.filas} gestiones
            </option>
          ))}
        </select>
        <label className="ic-field__label" htmlFor="archivo-gestiones">
          Archivo de gestiones (corte)
        </label>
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
          <span className="ic-field__hint">Por defecto, la fecha del listado</span>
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
  if (!d.cargando && !d.listados.length) {
    return (
      <div className="ic-alert ic-alert--info">
        Todavía no hay datos. Deje los archivos en la carpeta INPUT y ejecute <code>npm run cargar</code>.
      </div>
    );
  }
  return (
    <>
      {d.avisoGestiones && <div className="ic-alert ic-alert--warning ic-mb-4">{d.avisoGestiones}</div>}
      {d.cargando && <p className="ic-text-muted" aria-live="polite">Cargando datos…</p>}
    </>
  );
}

export function useListo(): boolean {
  const d = useDatos();
  return d.configurado && !d.error && !d.cargando && d.calculo !== null;
}
