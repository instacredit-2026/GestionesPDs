/**
 * Columnas calculadas y resumen de los MOB de una cosecha
 * (port de resumen_cuentas/calculos.py y resumen.py de proyecto-Gestiones-Cosecha; reglas en su COLUMNAS_CALCULADAS.md).
 *
 * Diferencias con PD: la fecha de gestión es la MÁS RECIENTE (no la primera), el pago se clasifica en
 * Cumple / Pago parcial / Sin pago, y no hay corte, correo ni rango de promesas.
 */

import type { CuentaMob } from './mob';
import { ENCABEZADOS, ENCABEZADOS_GESTIONES, type Fila, type Seccion } from './resumen';
import type { Gestion } from './tipos';

export type EstadoPago = 'Cumple' | 'Pago parcial' | 'Sin pago';

export interface CuentaMobCalculada extends CuentaMob {
  /** Número de gestiones con esa Llave (0 si no tiene). */
  cantidad_gestiones: number;
  /** Fecha Completa MÁS RECIENTE entre las gestiones de la cuenta (no la última fila). */
  fecha_gestion: string | null;
  tiene_fecha_gestion: boolean;
  /** Cumple si Pagos ≥ umbral; Pago parcial si 0 < Pagos < umbral; Sin pago si Pagos ≤ 0 o vacío. */
  estado_pago: EstadoPago;
  tiene_promesa: boolean;
  promesa_fecha: string | null;
}

export interface ResultadoMob {
  cuentas: CuentaMobCalculada[];
  /** Gestiones de los créditos del listado, en el orden del archivo. */
  gestionesDelListado: Gestion[];
}

export function estadoPago(pagos: number | null, umbral: number): EstadoPago {
  const p = pagos ?? 0;
  if (p >= umbral) return 'Cumple';
  return p > 0 ? 'Pago parcial' : 'Sin pago';
}

export function calcularMob(cuentas: CuentaMob[], gestiones: Gestion[], umbral: number): ResultadoMob {
  const llaves = new Set(cuentas.filter((c) => c.llave !== '').map((c) => c.llave));
  const g = gestiones
    .filter((x) => llaves.has(x.llave))
    .sort((a, b) => a.fecha_corte.localeCompare(b.fecha_corte) || a.orden - b.orden);

  const conteo = new Map<string, number>();
  const ultima = new Map<string, string>();
  for (const x of g) {
    conteo.set(x.llave, (conteo.get(x.llave) ?? 0) + 1);
    const previa = ultima.get(x.llave);
    if (x.fecha_completa && (!previa || x.fecha_completa > previa)) ultima.set(x.llave, x.fecha_completa);
  }

  return {
    cuentas: cuentas.map((c) => {
      const fecha = ultima.get(c.llave) ?? null;
      return {
        ...c,
        cantidad_gestiones: conteo.get(c.llave) ?? 0,
        fecha_gestion: fecha,
        tiene_fecha_gestion: fecha !== null,
        estado_pago: estadoPago(c.pagos, umbral),
        tiene_promesa: c.fecha_promesa !== null,
        promesa_fecha: c.fecha_promesa,
      };
    }),
    gestionesDelListado: g,
  };
}

const contar = <T>(xs: T[], f: (x: T) => boolean) => xs.reduce((n, x) => n + (f(x) ? 1 : 0), 0);

/** Secciones del resumen MOB, como la hoja "Resumen" del Excel de cosecha (secciones 1, 2, 3 y 6). */
export function construirSeccionesMob(cuentas: CuentaMobCalculada[], umbral: number): Seccion[] {
  const d = cuentas.filter((c) => c.llave !== '');
  const total = d.length;
  const totGest = d.reduce((s, c) => s + c.cantidad_gestiones, 0);
  const conFecha = contar(d, (c) => c.tiene_fecha_gestion);

  // 2 ─ Gestiones por cuenta (0, 1, 2, 3, 4 o más)
  const filasG: Fila[] = [];
  for (let k = 0; k < 4; k++) {
    const n = contar(d, (c) => c.cantidad_gestiones === k);
    filasG.push({
      id: `g${k}`, concepto: k === 1 ? '1 gestión' : `${k} gestiones`, valor: n, base: 'total', nivel: 1,
      extraId: `tg${k}`, extraValor: k * n,
    });
  }
  const mas4 = d.filter((c) => c.cantidad_gestiones >= 4);
  filasG.push({
    id: 'g4', concepto: '4 o más gestiones', valor: mas4.length, base: 'total', nivel: 1,
    extraId: 'tg4', extraValor: mas4.reduce((s, c) => s + c.cantidad_gestiones, 0),
  });
  filasG.push({ id: 'g_total', concepto: 'Total', valor: total, base: 'total', total: true, extraId: 'tg_total', extraValor: totGest });
  filasG.push({ id: 'g_prom', concepto: 'Promedio de gestiones por cuenta', valor: total ? totGest / total : 0, formato: 'decimal' });

  // 3 ─ Pagos según el umbral
  const cumplen = contar(d, (c) => (c.pagos ?? 0) >= umbral);
  const parcial = contar(d, (c) => (c.pagos ?? 0) > 0 && (c.pagos ?? 0) < umbral);
  const conPromesa = contar(d, (c) => c.tiene_promesa);

  return [
    {
      id: 'cuentas',
      titulo: 'Cuentas y gestiones',
      encabezados: ENCABEZADOS,
      filas: [
        { id: 'total', concepto: 'Total de cuentas', valor: total, total: true },
        { id: 'tot_gest', concepto: 'Total de gestiones realizadas', valor: totGest },
        { id: 'con_fecha', concepto: 'Cuentas con fecha de gestión', valor: conFecha, base: 'total', nivel: 1 },
        { id: 'sin_fecha', concepto: 'Cuentas sin fecha de gestión', valor: total - conFecha, base: 'total', nivel: 1 },
      ],
    },
    { id: 'gestiones', titulo: 'Gestiones por cuenta', encabezados: ENCABEZADOS_GESTIONES, filas: filasG },
    {
      id: 'pagos',
      titulo: `Pagos según el umbral (${Math.round(umbral * 100)} %)`,
      encabezados: ENCABEZADOS,
      filas: [
        { id: 'cumplen', concepto: 'Cumplen (Pagos ≥ umbral)', valor: cumplen, base: 'total' },
        { id: 'no_cumplen', concepto: 'No cumplen', valor: total - cumplen, base: 'total' },
        { id: 'parcial', concepto: 'Pago parcial (0 < Pagos < umbral)', valor: parcial, base: 'no_cumplen', nivel: 1 },
        { id: 'sin_pago', concepto: 'Sin pago (Pagos ≤ 0 o vacío)', valor: total - cumplen - parcial, base: 'no_cumplen', nivel: 1 },
      ],
    },
    {
      id: 'promesas',
      titulo: 'Promesas',
      encabezados: ENCABEZADOS,
      filas: [
        { id: 'prom_con', concepto: 'Con promesa', valor: conPromesa, base: 'total' },
        { id: 'prom_sin', concepto: 'Sin promesa', valor: total - conPromesa, base: 'total' },
      ],
    },
  ];
}
