'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EstadoDatos, PanelParametros, SelectorFecha, useHayDatos, useListo } from '@/components/Controles';
import { SoloResumenBienvenida } from '@/components/Bienvenida';
import { CuentasMob } from '@/components/CuentasMob';
import { useDatos } from '@/components/DatosProvider';
import { Hero } from '@/components/Hero';
import type { CuentaCalculada } from '@/lib/calculos';
import { formatoFecha } from '@/lib/fechas';

type Filtro = 'todas' | 'sin_gestion' | 'con_gestion' | 'no_cumple' | 'corte_sin_correo' | 'promesa_rango' | 'vencida_sin_codigo';

const FILTROS: { id: Filtro; texto: string; f: (c: CuentaCalculada) => boolean }[] = [
  { id: 'todas', texto: 'Todas', f: () => true },
  { id: 'sin_gestion', texto: 'Sin gestión', f: (c) => !c.tiene_fecha_gestion },
  { id: 'con_gestion', texto: 'Con gestión', f: (c) => c.tiene_fecha_gestion },
  { id: 'no_cumple', texto: 'No cumplen pagos', f: (c) => c.no_cumple_pagos },
  { id: 'corte_sin_correo', texto: 'Corte ≤ límite sin correo', f: (c) => c.corte_menor_igual && !c.se_envio_correo },
  { id: 'promesa_rango', texto: 'Promesa en el rango', f: (c) => c.promesa_en_rango },
  { id: 'vencida_sin_codigo', texto: 'Vencidas sin VCD/VOC', f: (c) => c.vencida_con_vcd_voc === false },
];

/** Columnas del CSV: originales + calculadas (como la hoja "Cuentas" del Excel). */
const COLUMNAS_CSV: [string, (c: CuentaCalculada) => unknown][] = [
  ['Cosecha', (c) => formatoFecha(c.cosecha)], ['Llave', (c) => c.llave], ['Canal', (c) => c.canal],
  ['Modalidad Resumen', (c) => c.modalidad_resumen], ['nombre_mod', (c) => c.nombre_mod],
  ['Clasificación Credito', (c) => c.clasificacion_credito], ['$ Pagaré', (c) => c.pagare], ['$ Cuota', (c) => c.cuota],
  ['Rango Edades', (c) => c.rango_edades], ['Asesor', (c) => c.asesor], ['Correo', (c) => c.correo],
  ['Celular', (c) => c.celular], ['PD', (c) => c.pd], ['Forma de pago', (c) => c.forma_pago],
  ['primera_cuota', (c) => formatoFecha(c.primera_cuota)], ['Lugar de trabajo', (c) => c.lugar_trabajo],
  ['Capacidad Descuento', (c) => c.capacidad_descuento], ['Monto Disponible', (c) => c.monto_disponible],
  ['Identificacion', (c) => c.identificacion], ['Comentario', (c) => c.comentario], ['Pagos', (c) => c.pagos],
  ['Fecha Promesa', (c) => formatoFecha(c.fecha_promesa)], ['Estatus Promesa', (c) => c.estatus_promesa],
  ['Cantidad_Gestiones', (c) => c.cantidad_gestiones], ['Fecha_Gestion', (c) => formatoFecha(c.fecha_gestion, true)],
  ['Tiene_Fecha_Gestion', (c) => c.tiene_fecha_gestion], ['Se_Envio_Correo', (c) => c.se_envio_correo],
  ['Comentario_Correo', (c) => c.comentario_correo], ['No_Cumple_Pagos', (c) => c.no_cumple_pagos],
  ['Corte_Menor_Igual', (c) => c.corte_menor_igual], ['Promesa_Fecha', (c) => formatoFecha(c.promesa_fecha)],
  ['Promesa_En_Rango', (c) => c.promesa_en_rango], ['Vencida_Con_VCD_VOC', (c) => c.vencida_con_vcd_voc],
];

function celdaCsv(v: unknown): string {
  if (v === null || v === undefined) return '';
  const t = typeof v === 'boolean' ? (v ? 'VERDADERO' : 'FALSO') : typeof v === 'number' ? String(v).replace('.', ',') : String(v);
  return /[;"\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
}

function descargarCsv(filas: CuentaCalculada[], nombre: string) {
  const lineas = [COLUMNAS_CSV.map(([c]) => c).join(';'), ...filas.map((c) => COLUMNAS_CSV.map(([, f]) => celdaCsv(f(c))).join(';'))];
  const blob = new Blob(['﻿' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(a.href);
}

const Si = ({ v }: { v: boolean | null }) =>
  v === null ? <span className="ic-text-muted">–</span> : v ? <span className="ic-badge ic-badge--success">Sí</span> : <span className="ic-badge ic-badge--danger">No</span>;

const POR_PAGINA = 100;

/** Color del tipo de PD: 1PD (verde, el más positivo) → 4PD (rojo, el más negativo). Otro valor: neutro. */
function clasePd(pd: string): string {
  const n = /^\s*(\d+)\s*PD/i.exec(pd)?.[1];
  return n && Number(n) >= 1 && Number(n) <= 4 ? `ic-pd--${n}` : 'ic-badge--info';
}

export default function PaginaCuentas() {
  const { cartera } = useDatos();
  if (cartera === 'bienvenida') return <SoloResumenBienvenida />;
  return cartera === 'mob' ? <CuentasMob /> : <CuentasPd />;
}

function CuentasPd() {
  const d = useDatos();
  const listo = useListo();
  const hayDatos = useHayDatos();
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [buscar, setBuscar] = useState('');
  const [tipoPd, setTipoPd] = useState('');
  const [pagina, setPagina] = useState(0);

  // Tipos de PD presentes en el listado (1PD, 2PD, …), en orden.
  const tiposPd = useMemo(
    () => [...new Set((d.calculo?.cuentas ?? []).map((c) => (c.pd ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true })),
    [d.calculo],
  );
  const pdElegido = tiposPd.includes(tipoPd) ? tipoPd : '';

  const filas = useMemo(() => {
    const f = FILTROS.find((x) => x.id === filtro)!.f;
    const q = buscar.trim().toUpperCase();
    return (d.calculo?.cuentas ?? []).filter(
      (c) =>
        c.llave !== '' &&
        f(c) &&
        (!pdElegido || (c.pd ?? '').trim() === pdElegido) &&
        (!q || [c.llave, c.asesor, c.identificacion, c.canal].some((x) => (x ?? '').toUpperCase().includes(q))),
    );
  }, [d.calculo, filtro, buscar, pdElegido]);
  const paginas = Math.max(1, Math.ceil(filas.length / POR_PAGINA));
  const pag = Math.min(pagina, paginas - 1);
  const visibles = filas.slice(pag * POR_PAGINA, (pag + 1) * POR_PAGINA);

  return (
    <section className="ic-section">
      <Hero
        etiqueta="Gestiones PD · Detalle"
        titulo="Cuentas en PD"
        mascota="prestamito_leyendo"
        bajada="Cada cuenta con sus columnas calculadas. Filtrá, buscá y entrá a su historial de gestiones."
      >
        {listo && (
          <button
            type="button"
            className="ic-btn ic-btn--primary"
            disabled={!filas.length}
            onClick={() => descargarCsv(filas, `Cuentas ${d.dia}.csv`)}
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
              <input
                id="buscar"
                className="ic-input"
                placeholder=" "
                value={buscar}
                onChange={(e) => {
                  setBuscar(e.target.value);
                  setPagina(0);
                }}
              />
              <label className="ic-field__label" htmlFor="buscar">
                Buscar Llave, asesor, cédula
              </label>
            </div>
            <div className="ic-field ic-field--pd">
              <select
                id="tipo-pd"
                className="ic-select"
                value={pdElegido}
                onChange={(e) => {
                  setTipoPd(e.target.value);
                  setPagina(0);
                }}
              >
                <option value="">Todos</option>
                {tiposPd.map((t) => (
                  <option key={t} value={t}>
                    {t} · {(d.calculo?.cuentas ?? []).filter((c) => (c.pd ?? '').trim() === t).length} cuentas
                  </option>
                ))}
              </select>
              <label className="ic-field__label" htmlFor="tipo-pd">
                Tipo de PD
              </label>
            </div>
            <div className="ic-chips" role="group" aria-label="Filtros">
              {FILTROS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  className={`ic-btn ic-btn--sm ${filtro === x.id ? 'ic-btn--primary' : 'ic-btn--secondary'}`}
                  aria-pressed={filtro === x.id}
                  onClick={() => {
                    setFiltro(x.id);
                    setPagina(0);
                  }}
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
                  <th>Llave</th>
                  <th>PD</th>
                  <th>Asesor</th>
                  <th>Canal</th>
                  <th>Corte</th>
                  <th className="ic-num">Pagos</th>
                  <th>Promesa</th>
                  <th>Estatus promesa</th>
                  <th className="ic-num">Gestiones</th>
                  <th>Primera gestión</th>
                  <th>Correo</th>
                  <th>Vencida con VCD/VOC</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((c) => (
                  <tr key={c.fila}>
                    <td>
                      <Link href={`/gestiones/?llave=${encodeURIComponent(c.llave)}`}>{c.llave}</Link>
                    </td>
                    <td>
                      {c.pd && <span className={`ic-badge ${clasePd(c.pd)}`}>{c.pd}</span>}
                    </td>
                    <td>{c.asesor}</td>
                    <td>{c.canal}</td>
                    <td className={c.corte_menor_igual ? undefined : 'ic-text-muted'}>{formatoFecha(c.primera_cuota)}</td>
                    <td className="ic-num">
                      {c.pagos === null ? '' : `${(c.pagos * 100).toFixed(1).replace('.', ',')} %`}
                    </td>
                    <td>
                      {formatoFecha(c.promesa_fecha)}
                      {c.promesa_en_rango && <span className="ic-badge ic-badge--info ic-ml-2">En rango</span>}
                    </td>
                    <td>{c.estatus_promesa}</td>
                    <td className="ic-num">{c.cantidad_gestiones}</td>
                    <td>{formatoFecha(c.fecha_gestion, true)}</td>
                    <td title={c.comentario_correo ?? undefined}>
                      <Si v={c.se_envio_correo} />
                    </td>
                    <td>
                      <Si v={c.vencida_con_vcd_voc} />
                    </td>
                  </tr>
                ))}
                {!visibles.length && (
                  <tr className="ic-table__empty">
                    <td colSpan={12}>No hay cuentas con este filtro.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {paginas > 1 && (
            <div className="ic-flex ic-items-center ic-justify-center ic-gap-4 ic-mt-4">
              <button type="button" className="ic-btn ic-btn--secondary ic-btn--sm" disabled={pag === 0} onClick={() => setPagina(pag - 1)}>
                Anterior
              </button>
              <span>
                Página {pag + 1} de {paginas}
              </span>
              <button
                type="button"
                className="ic-btn ic-btn--secondary ic-btn--sm"
                disabled={pag >= paginas - 1}
                onClick={() => setPagina(pag + 1)}
              >
                Siguiente
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
