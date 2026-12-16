'use client';

import Link from 'next/link';
import type { GrupoBienvenida, ResumenBienvenida } from '@/lib/bienvenida';
import { formatoFecha } from '@/lib/fechas';
import { fmtEntero } from '@/lib/resumen';
import { SelectorCartera } from './Controles';

const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1).replace('.', ',')} %` : '–');
const dinero = (n: number) => `$${fmtEntero(Math.round(n))}`;

/** Resumen de la llamada de bienvenida: cuentas formalizadas vs llamadas (cifras ya calculadas en local). */
export function Bienvenida({ r }: { r: ResumenBienvenida }) {
  const t = r.totales;
  const posterioresAlCorte = t.sinGestion - (t.cuentasHastaCorte - t.gestionadasHastaCorte);
  const tarjetas = [
    {
      tono: 'verde',
      titulo: 'Cuentas formalizadas',
      valor: fmtEntero(t.cuentas),
      detalle: r.formalizacion
        ? `del ${formatoFecha(r.formalizacion.desde)} al ${formatoFecha(r.formalizacion.hasta)}`
        : 'en la bitácora',
    },
    {
      tono: 'lima',
      titulo: 'Monto colocado',
      valor: dinero(t.monto),
      detalle: `${dinero(t.montoGestionado)} de cuentas con llamada (${pct(t.montoGestionado, t.monto)})`,
    },
    {
      tono: 'navy',
      titulo: 'Solicitudes con llamada',
      valor: fmtEntero(t.solicitudesLlamadas),
      detalle: `${fmtEntero(t.gestiones)} intentos · ${fmtEntero(t.solicitudesFuera)} fuera de la bitácora`,
    },
    {
      tono: 'cielo',
      titulo: 'Formalizadas gestionadas',
      valor: pct(t.gestionadas, t.cuentas),
      detalle: `${fmtEntero(t.gestionadas)} de ${fmtEntero(t.cuentas)} · ${fmtEntero(t.sinGestion)} sin llamada`,
    },
    {
      tono: 'amarillo',
      titulo: 'Gestionadas hasta el corte',
      valor: pct(t.gestionadasHastaCorte, t.cuentasHastaCorte),
      detalle: t.corte ? `formalizadas hasta el ${formatoFecha(t.corte)}` : 'sin llamadas a cuentas de la bitácora',
    },
    {
      tono: 'naranja',
      titulo: 'Contactadas',
      valor: pct(t.contactadas, t.gestionadas),
      detalle: `${fmtEntero(t.contactadas)} de ${fmtEntero(t.gestionadas)} gestionadas atendieron`,
    },
  ];

  return (
    <>
      <div className="ic-kpis ic-kpis--3">
        {tarjetas.map((k) => (
          <div key={k.titulo} className={`ic-kpi ic-kpi--${k.tono}`}>
            <span className="ic-kpi__titulo">{k.titulo}</span>
            <span className="ic-kpi__valor">{k.valor}</span>
            <span className="ic-kpi__detalle">{k.detalle}</span>
          </div>
        ))}
      </div>

      <div className="ic-resumen-grid">
        <div className="ic-card ic-resumen-card">
          <h3 className="ic-card__title">1. Formalizadas vs gestionadas</h3>
          <div className="ic-table-wrap">
            <table className="ic-table ic-table--resumen">
              <thead>
                <tr>
                  <th>Concepto</th>
                  <th className="ic-num">Cantidad</th>
                  <th className="ic-num">%</th>
                </tr>
              </thead>
              <tbody>
                <tr className="ic-fila-total">
                  <td>Solicitudes formalizadas (bitácora)</td>
                  <td className="ic-num">{fmtEntero(t.cuentas)}</td>
                  <td className="ic-num">100,0 %</td>
                </tr>
                <tr>
                  <td className="ic-sangria">Con llamada de bienvenida</td>
                  <td className="ic-num">{fmtEntero(t.gestionadas)}</td>
                  <td className="ic-num">{pct(t.gestionadas, t.cuentas)}</td>
                </tr>
                <tr>
                  <td className="ic-sangria">Sin llamada</td>
                  <td className="ic-num">{fmtEntero(t.sinGestion)}</td>
                  <td className="ic-num">{pct(t.sinGestion, t.cuentas)}</td>
                </tr>
                {t.corte && (
                  <tr>
                    <td className="ic-sangria-2">Formalizadas después del {formatoFecha(t.corte)} (aún sin llamar)</td>
                    <td className="ic-num">{fmtEntero(posterioresAlCorte)}</td>
                    <td className="ic-num">{pct(posterioresAlCorte, t.sinGestion)}</td>
                  </tr>
                )}
                <tr className="ic-fila-total">
                  <td>Solicitudes en Gestiones Llamadas</td>
                  <td className="ic-num">{fmtEntero(t.solicitudesLlamadas)}</td>
                  <td className="ic-num">100,0 %</td>
                </tr>
                <tr>
                  <td className="ic-sangria">De la bitácora</td>
                  <td className="ic-num">{fmtEntero(t.solicitudesLlamadas - t.solicitudesFuera)}</td>
                  <td className="ic-num">{pct(t.solicitudesLlamadas - t.solicitudesFuera, t.solicitudesLlamadas)}</td>
                </tr>
                <tr>
                  <td className="ic-sangria">Fuera de la bitácora (otro período)</td>
                  <td className="ic-num">{fmtEntero(t.solicitudesFuera)}</td>
                  <td className="ic-num">{pct(t.solicitudesFuera, t.solicitudesLlamadas)}</td>
                </tr>
                <tr className="ic-fila-total">
                  <td>Intentos de llamada</td>
                  <td className="ic-num">{fmtEntero(t.gestiones)}</td>
                  <td className="ic-num">100,0 %</td>
                </tr>
                <tr>
                  <td className="ic-sangria">A cuentas de la bitácora</td>
                  <td className="ic-num">{fmtEntero(t.gestionesFormalizadas)}</td>
                  <td className="ic-num">{pct(t.gestionesFormalizadas, t.gestiones)}</td>
                </tr>
                <tr>
                  <td className="ic-sangria">Promedio por cuenta gestionada</td>
                  <td className="ic-num">{t.gestionadas ? (t.gestionesFormalizadas / t.gestionadas).toFixed(2).replace('.', ',') : '–'}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="ic-card ic-resumen-card">
          <h3 className="ic-card__title">2. Monto colocado</h3>
          <div className="ic-table-wrap">
            <table className="ic-table ic-table--resumen">
              <thead>
                <tr>
                  <th>Concepto</th>
                  <th className="ic-num">Monto</th>
                  <th className="ic-num">%</th>
                </tr>
              </thead>
              <tbody>
                <tr className="ic-fila-total">
                  <td>Monto colocado</td>
                  <td className="ic-num">{dinero(t.monto)}</td>
                  <td className="ic-num">100,0 %</td>
                </tr>
                <tr>
                  <td className="ic-sangria">De cuentas con llamada</td>
                  <td className="ic-num">{dinero(t.montoGestionado)}</td>
                  <td className="ic-num">{pct(t.montoGestionado, t.monto)}</td>
                </tr>
                <tr>
                  <td className="ic-sangria">De cuentas sin llamada</td>
                  <td className="ic-num">{dinero(t.monto - t.montoGestionado)}</td>
                  <td className="ic-num">{pct(t.monto - t.montoGestionado, t.monto)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <h4 className="ic-card__title ic-mt-4">Por sucursal</h4>
          <Barras filas={r.porSucursal.map((g) => ({ etiqueta: g.clave, valor: g.monto }))} formato={dinero} total={t.monto} />
        </div>

        <div className="ic-card">
          <h3 className="ic-card__title">3. Resultado de las llamadas</h3>
          <div className="ic-table-wrap">
            <table className="ic-table ic-table--resumen">
              <thead>
                <tr>
                  <th>Estatus de llamada</th>
                  <th className="ic-num">Intentos</th>
                  <th className="ic-num">Cuentas (último intento)</th>
                </tr>
              </thead>
              <tbody>
                {r.porEstatus.map((e) => (
                  <tr key={e.estatus}>
                    <td>{e.estatus}</td>
                    <td className="ic-num">{fmtEntero(e.intentos)}</td>
                    <td className="ic-num">
                      {fmtEntero(e.ultimo)} <small className="ic-text-muted">({pct(e.ultimo, t.gestionadas)})</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h4 className="ic-card__title ic-mt-4">Cuentas según intentos de llamada</h4>
          <Barras
            filas={r.intentos.map((i, n) => ({ etiqueta: i.etiqueta, valor: i.cuentas, alerta: n === 0 }))}
            formato={fmtEntero}
            total={t.cuentas}
          />
        </div>

        <TablaGrupos numero={4} titulo="Por sucursal de origen" columna="Sucursal" grupos={r.porSucursal} />
        <TablaGrupos numero={5} titulo="Por medio de captación" columna="Medio" grupos={r.porMedio} />
        <TablaGrupos numero={6} titulo="Por categorización" columna="Categoría" grupos={r.porCategoria} />
        <TablaGrupos
          numero={7}
          titulo="Por fecha de formalización"
          columna="Fecha"
          grupos={r.porFecha.map((g) => ({ ...g, clave: formatoFecha(g.clave) || g.clave }))}
        />
      </div>
    </>
  );
}

/** Cuentas, gestionadas, cobertura y monto colocado por grupo, con fila de total. */
function TablaGrupos({ numero, titulo, columna, grupos }: { numero: number; titulo: string; columna: string; grupos: GrupoBienvenida[] }) {
  const total = grupos.reduce(
    (a, g) => ({ ...a, cuentas: a.cuentas + g.cuentas, gestionadas: a.gestionadas + g.gestionadas, monto: a.monto + g.monto }),
    { clave: 'Total', cuentas: 0, gestionadas: 0, contactadas: 0, monto: 0, montoGestionado: 0 },
  );
  const fila = (g: GrupoBienvenida, esTotal = false) => (
    <tr key={g.clave} className={esTotal ? 'ic-fila-total' : undefined}>
      <td>{g.clave}</td>
      <td className="ic-num">{fmtEntero(g.cuentas)}</td>
      <td className="ic-num">{fmtEntero(g.gestionadas)}</td>
      <td className="ic-num">{pct(g.gestionadas, g.cuentas)}</td>
      <td className="ic-num">{dinero(g.monto)}</td>
      <td className="ic-num">{pct(g.monto, total.monto)}</td>
    </tr>
  );
  return (
    <div className="ic-card ic-resumen-card">
      <h3 className="ic-card__title">
        {numero}. {titulo}
      </h3>
      <div className="ic-table-wrap">
        <table className="ic-table ic-table--resumen">
          <thead>
            <tr>
              <th>{columna}</th>
              <th className="ic-num">Cuentas</th>
              <th className="ic-num">Gestionadas</th>
              <th className="ic-num">% gestionadas</th>
              <th className="ic-num">Monto colocado</th>
              <th className="ic-num">% del monto</th>
            </tr>
          </thead>
          <tbody>
            {grupos.map((g) => fila(g))}
            {fila(total, true)}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Barras horizontales de una sola serie con etiqueta directa (mismo estilo que "Cuentas según cantidad de gestiones"). */
function Barras({ filas, formato, total }: { filas: { etiqueta: string; valor: number; alerta?: boolean }[]; formato: (n: number) => string; total: number }) {
  const max = Math.max(1, ...filas.map((f) => f.valor));
  return (
    <div className={`ic-barras${formato === dinero ? ' ic-barras--monto' : ''}`} role="img" aria-label={filas.map((f) => `${f.etiqueta}: ${formato(f.valor)}`).join('; ')}>
      {filas.map((f) => (
        <div key={f.etiqueta} className="ic-barras__fila">
          <span className="ic-barras__etiqueta">{f.etiqueta}</span>
          <span className="ic-barras__pista">
            <span className={`ic-barras__barra${f.alerta ? ' ic-barras__barra--alerta' : ''}`} style={{ width: `${(f.valor / max) * 100}%` }} />
          </span>
          <span className="ic-barras__valor">
            {formato(f.valor)} <small>({total ? ((f.valor / total) * 100).toFixed(0) : 0} %)</small>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Cuentas y Gestiones con la cartera de bienvenida: solo hay resumen (el detalle no sale del equipo). */
export function SoloResumenBienvenida() {
  return (
    <section className="ic-section">
      <SelectorCartera />
      <div className="ic-alert ic-alert--info">
        La llamada de bienvenida solo tiene resumen: el detalle de cuentas y llamadas se calcula en local y no se sube al
        sitio. <Link href="/">Ver el resumen</Link>
      </div>
    </section>
  );
}
