'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EstadoDatos, PanelParametros, SelectorFecha, useHayDatos, useListo } from '@/components/Controles';
import { useDatos } from '@/components/DatosProvider';
import { Hero } from '@/components/Hero';
import { formatoFecha } from '@/lib/fechas';
import type { CuentaMobCalculada } from '@/lib/mob-calculos';

type Filtro = 'todas' | 'sin_gestion' | 'con_gestion' | 'cumple' | 'parcial' | 'sin_pago' | 'con_promesa';

const FILTROS: { id: Filtro; texto: string; f: (c: CuentaMobCalculada) => boolean }[] = [
  { id: 'todas', texto: 'Todas', f: () => true },
  { id: 'sin_gestion', texto: 'Sin gestión', f: (c) => !c.tiene_fecha_gestion },
  { id: 'con_gestion', texto: 'Con gestión', f: (c) => c.tiene_fecha_gestion },
  { id: 'cumple', texto: 'Cumplen', f: (c) => c.estado_pago === 'Cumple' },
  { id: 'parcial', texto: 'Pago parcial', f: (c) => c.estado_pago === 'Pago parcial' },
  { id: 'sin_pago', texto: 'Sin pago', f: (c) => c.estado_pago === 'Sin pago' },
  { id: 'con_promesa', texto: 'Con promesa', f: (c) => c.tiene_promesa },
];

/** Columnas del CSV: las de la hoja "Cuentas" del Excel de cosecha (originales + calculadas). */
const COLUMNAS_CSV: [string, (c: CuentaMobCalculada) => unknown][] = [
  ['cosecha', (c) => formatoFecha(c.cosecha)], ['nit', (c) => c.nit], ['num_solicitud', (c) => c.num_solicitud],
  ['credito', (c) => c.credito], ['Llave', (c) => c.llave], ['primera_cuota', (c) => formatoFecha(c.primera_cuota)],
  ['monto_pagare', (c) => c.monto_pagare], ['MOB', (c) => c.mob], ['dia', (c) => c.dia],
  ['f_reporte', (c) => formatoFecha(c.f_reporte)], ['pais', (c) => c.pais], ['monto_colocado', (c) => c.monto_colocado],
  ['cliente', (c) => c.cliente], ['cedula', (c) => c.cedula], ['tipo_credito', (c) => c.tipo_credito],
  ['suc_origen', (c) => c.suc_origen], ['score', (c) => c.score],
  ['fecha_aprobado', (c) => formatoFecha(c.fecha_aprobado, true)], ['fecha_formalizado', (c) => formatoFecha(c.fecha_formalizado, true)],
  ['categorizacion', (c) => c.categorizacion], ['MODALIDAD', (c) => c.modalidad],
  ['Fecha Promesa', (c) => formatoFecha(c.fecha_promesa)], ['Pagos', (c) => c.pagos], ['CUOTA', (c) => c.cuota],
  ['Pago', (c) => c.pago], ['DIFF', (c) => c.diff], ['Cantidad_Gestiones', (c) => c.cantidad_gestiones],
  ['Fecha_Gestion', (c) => formatoFecha(c.fecha_gestion, true)], ['Tiene_Fecha_Gestion', (c) => c.tiene_fecha_gestion],
  ['Estado_Pago', (c) => c.estado_pago], ['Tiene_Promesa', (c) => c.tiene_promesa],
  ['Promesa_Fecha', (c) => formatoFecha(c.promesa_fecha)],
];

function celdaCsv(v: unknown): string {
  if (v === null || v === undefined) return '';
  const t = typeof v === 'boolean' ? (v ? 'VERDADERO' : 'FALSO') : typeof v === 'number' ? String(v).replace('.', ',') : String(v);
  return /[;"\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
}

function descargarCsv(filas: CuentaMobCalculada[], nombre: string) {
  const lineas = [COLUMNAS_CSV.map(([c]) => c).join(';'), ...filas.map((c) => COLUMNAS_CSV.map(([, f]) => celdaCsv(f(c))).join(';'))];
  const blob = new Blob(['﻿' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(a.href);
}

const TONO_PAGO = { Cumple: 'ic-badge--success', 'Pago parcial': 'ic-badge--warning', 'Sin pago': 'ic-badge--danger' } as const;

/** Pestaña Cuentas con la cartera MOB. */
export function CuentasMob() {
  const { mob } = useDatos();
  const listo = useListo();
  const hayDatos = useHayDatos();
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [buscar, setBuscar] = useState('');

  const filas = useMemo(() => {
    const f = FILTROS.find((x) => x.id === filtro)!.f;
    const q = buscar.trim().toUpperCase();
    return (mob.calculo?.cuentas ?? []).filter(
      (c) =>
        c.llave !== '' &&
        f(c) &&
        (!q || [c.llave, c.cliente, c.cedula, c.suc_origen, c.tipo_credito].some((x) => (x ?? '').toUpperCase().includes(q))),
    );
  }, [mob.calculo, filtro, buscar]);

  return (
    <section className="ic-section">
      <Hero
        etiqueta="MOB de cosecha · Detalle"
        titulo={`Cuentas ${mob.etiqueta ?? 'MOB'}`}
        mascota="prestamito_leyendo"
        bajada="Cada crédito de la cosecha con sus columnas calculadas. Filtrá, buscá y entrá a su historial de gestiones."
      >
        {listo && (
          <button
            type="button"
            className="ic-btn ic-btn--primary"
            disabled={!filas.length}
            onClick={() => descargarCsv(filas, `Cuentas ${mob.etiqueta ?? 'MOB'}.csv`)}
          >
            Exportar CSV
          </button>
        )}
      </Hero>
      <EstadoDatos />
      <SelectorFecha />
      {hayDatos && <PanelParametros />}
      {listo && (
        <>
          <div className="ic-toolbar">
            <div className="ic-field ic-field--buscar">
              <input id="buscar-mob" className="ic-input" placeholder=" " value={buscar} onChange={(e) => setBuscar(e.target.value)} />
              <label className="ic-field__label" htmlFor="buscar-mob">
                Buscar crédito, cliente, cédula
              </label>
            </div>
            <div className="ic-chips" role="group" aria-label="Filtros">
              {FILTROS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  className={`ic-btn ic-btn--sm ${filtro === x.id ? 'ic-btn--primary' : 'ic-btn--secondary'}`}
                  aria-pressed={filtro === x.id}
                  onClick={() => setFiltro(x.id)}
                >
                  {x.texto}
                </button>
              ))}
            </div>
          </div>
          <p className="ic-text-muted">{filas.length} cuenta(s)</p>
          <div className="ic-table-wrap">
            <table className="ic-table ic-table--compacta">
              <thead>
                <tr>
                  <th>Crédito</th>
                  <th>Cliente</th>
                  <th>Tipo</th>
                  <th>Sucursal</th>
                  <th>Primera cuota</th>
                  <th className="ic-num">Cuota</th>
                  <th className="ic-num">Pagos</th>
                  <th>Estado de pago</th>
                  <th>Promesa</th>
                  <th className="ic-num">Gestiones</th>
                  <th>Última gestión</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((c) => (
                  <tr key={c.fila}>
                    <td>
                      <Link href={`/gestiones/?llave=${encodeURIComponent(c.llave)}`}>{c.llave}</Link>
                    </td>
                    <td>{c.cliente}</td>
                    <td>{c.tipo_credito}</td>
                    <td>{c.suc_origen}</td>
                    <td>{formatoFecha(c.primera_cuota)}</td>
                    <td className="ic-num">{c.cuota === null ? '' : c.cuota.toFixed(2).replace('.', ',')}</td>
                    <td className="ic-num">{c.pagos === null ? '' : `${(c.pagos * 100).toFixed(1).replace('.', ',')} %`}</td>
                    <td>
                      <span className={`ic-badge ${TONO_PAGO[c.estado_pago]}`}>{c.estado_pago}</span>
                    </td>
                    <td>{formatoFecha(c.promesa_fecha)}</td>
                    <td className="ic-num">{c.cantidad_gestiones}</td>
                    <td>{formatoFecha(c.fecha_gestion, true)}</td>
                  </tr>
                ))}
                {!filas.length && (
                  <tr className="ic-table__empty">
                    <td colSpan={11}>No hay cuentas con este filtro.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
