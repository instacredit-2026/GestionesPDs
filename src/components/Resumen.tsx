'use client';

import { fmtEntero, porcentaje, valoresPorId, type Seccion } from '@/lib/resumen';

const fmtPorc = (x: number | null) => (x === null ? '' : `${(x * 100).toFixed(1).replace('.', ',')} %`);

/** Tabla de una sección del resumen: Concepto · Cantidad y luego las columnas en el orden de los encabezados. */
export function TablaSeccion({ seccion, valores }: { seccion: Seccion; valores: Record<string, number> }) {
  return (
    <div className="ic-card ic-resumen-card">
      <h3 className="ic-card__title">
        {seccion.titulo}
      </h3>
      <div className="ic-table-wrap">
        <table className="ic-table ic-table--resumen">
          <thead>
            <tr>
              {seccion.encabezados.map((e, i) => (
                <th key={e} className={i > 0 && e !== BASE ? 'ic-num' : undefined}>
                  {e}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {seccion.filas.map((f) => (
              <tr key={f.id} className={f.total ? 'ic-fila-total' : undefined}>
                <td className={f.nivel === 1 ? 'ic-sangria' : f.nivel === 2 ? 'ic-sangria-2' : undefined}>{f.concepto}</td>
                <td className="ic-num">{f.formato === 'decimal' ? f.valor.toFixed(2).replace('.', ',') : fmtEntero(f.valor)}</td>
                {/* Las demás columnas siguen el orden de los encabezados: %, Base del % o la celda extra. */}
                {seccion.encabezados.slice(2).map((e) =>
                  e.startsWith('%') ? (
                    <CeldaPorc key={e} pct={porcentaje(f, valores)} tope={f.pctTope} />
                  ) : e === BASE ? (
                    <td key={e} className="ic-text-muted">{f.base ? (NOMBRES_BASE[f.base] ?? f.base) : ''}</td>
                  ) : (
                    <td key={e} className="ic-num">{f.extraValor !== undefined ? fmtEntero(f.extraValor) : ''}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const BASE = 'Base del %';

/** Celda de %; con tope, más de 100 % se muestra como 100 % en verde. */
function CeldaPorc({ pct, tope }: { pct: number | null; tope?: boolean }) {
  const pasa = tope && pct !== null && pct > 1;
  return <td className={`ic-num${pasa ? ' ic-pct-ok' : ''}`}>{fmtPorc(pasa ? 1 : pct)}</td>;
}

/** Nombre corto de la fila que sirve de base del %. */
const NOMBRES_BASE: Record<string, string> = {
  total: 'Total',
  g_total: 'Total',
  nc: 'No cumplen',
  no_cumplen: 'No cumplen',
  corte: 'Corte ≤ límite',
  prom: 'Promesas',
  venc: 'Vencidas',
  venc_cod: 'Con visita',
};

/** Tarjetas KPI con las cifras principales. */
export function Kpis({ secciones }: { secciones: Seccion[] }) {
  const v = valoresPorId(secciones);
  const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1).replace('.', ',')} %` : '–');
  const tarjetas = [
    { tono: 'verde', titulo: 'Cuentas en PD', valor: fmtEntero(v.total), detalle: `${fmtEntero(v.tg_total)} gestiones registradas` },
    { tono: 'navy', titulo: 'Cuentas gestionadas', valor: pct(v.con_fg, v.total), detalle: `${fmtEntero(v.con_fg)} de ${fmtEntero(v.total)} · ${fmtEntero(v.sin_fg)} sin gestión` },
    { tono: 'cielo', titulo: 'Corte gestionado por correo', valor: pct(v.corte_correo, v.corte), detalle: `${fmtEntero(v.corte_correo)} de ${fmtEntero(v.corte)} cuentas` },
    { tono: 'amarillo', titulo: 'Promesas sin gestionar', valor: fmtEntero(v.prom_sg), detalle: `de ${fmtEntero(v.prom)} promesas en el rango` },
    { tono: 'naranja', titulo: 'Vencidas sin Visitas', valor: fmtEntero(v.venc_sin), detalle: `de ${fmtEntero(v.venc)} promesas vencidas` },
  ];
  return (
    <div className="ic-kpis ic-kpis--5">
      {tarjetas.map((t) => (
        <div key={t.titulo} className={`ic-kpi ic-kpi--${t.tono}`}>
          <span className="ic-kpi__titulo">{t.titulo}</span>
          <span className="ic-kpi__valor">{t.valor}</span>
          <span className="ic-kpi__detalle">{t.detalle}</span>
        </div>
      ))}
    </div>
  );
}

/** Tarjetas KPI del resumen MOB (como la hoja Resumen del Excel de cosecha). */
export function KpisMob({ secciones, etiqueta }: { secciones: Seccion[]; etiqueta: string }) {
  const v = valoresPorId(secciones);
  const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1).replace('.', ',')} %` : '–');
  const tarjetas = [
    { tono: 'verde', titulo: `Cuentas ${etiqueta}`, valor: fmtEntero(v.total), detalle: `${fmtEntero(v.tot_gest)} gestiones realizadas` },
    { tono: 'navy', titulo: 'Cuentas gestionadas', valor: pct(v.con_fecha, v.total), detalle: `${fmtEntero(v.con_fecha)} de ${fmtEntero(v.total)} · ${fmtEntero(v.sin_fecha)} sin gestión` },
    { tono: 'cielo', titulo: 'Cumplen el pago', valor: fmtEntero(v.cumplen), detalle: `${pct(v.cumplen, v.total)} de las cuentas` },
    { tono: 'amarillo', titulo: 'Pago parcial', valor: fmtEntero(v.parcial), detalle: `${fmtEntero(v.sin_pago)} sin pago` },
    { tono: 'naranja', titulo: 'Con promesa', valor: fmtEntero(v.prom_con), detalle: `${fmtEntero(v.prom_sin)} sin promesa` },
  ];
  return (
    <div className="ic-kpis ic-kpis--5">
      {tarjetas.map((t) => (
        <div key={t.titulo} className={`ic-kpi ic-kpi--${t.tono}`}>
          <span className="ic-kpi__titulo">{t.titulo}</span>
          <span className="ic-kpi__valor">{t.valor}</span>
          <span className="ic-kpi__detalle">{t.detalle}</span>
        </div>
      ))}
    </div>
  );
}

/** Barras horizontales: cuentas según cantidad de gestiones (0, 1, 2, 3, 4+). Una sola serie, etiquetas directas. */
export function BarrasGestiones({ secciones }: { secciones: Seccion[] }) {
  const s = secciones.find((x) => x.id === 'gestiones');
  if (!s) return null;
  const filas = s.barras ?? s.filas.filter((f) => /^g\d$/.test(f.id));
  const max = Math.max(1, ...filas.map((f) => f.valor));
  const total = filas.reduce((a, f) => a + f.valor, 0);
  return (
    <div className="ic-card">
      <h3 className="ic-card__title">Cuentas según cantidad de gestiones</h3>
      <div className="ic-barras" role="img" aria-label={filas.map((f) => `${f.concepto}: ${f.valor} cuentas`).join('; ')}>
        {filas.map((f) => (
          <div key={f.id} className="ic-barras__fila">
            <span className="ic-barras__etiqueta">{f.concepto}</span>
            <span className="ic-barras__pista">
              <span
                className={`ic-barras__barra${f.id === 'g0' ? ' ic-barras__barra--alerta' : ''}`}
                style={{ width: `${(f.valor / max) * 100}%` }}
              />
            </span>
            <span className="ic-barras__valor">
              {fmtEntero(f.valor)} <small>({total ? ((f.valor / total) * 100).toFixed(0) : 0} %)</small>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
