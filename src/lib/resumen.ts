/**
 * Secciones del resumen (port de construir_secciones en resumen_cuentas/resumen.py).
 * Aquí solo están los valores; el sitio los recalcula al cambiar cualquier parámetro.
 */

import type { CuentaCalculada } from './calculos';
import type { Parametros } from './tipos';

export interface Fila {
  /** Identificador de la fila (mismos ids que resumen.py: total, con_fg, g0…, nc, corte, prom, venc…). */
  id: string;
  concepto: string;
  valor: number;
  /** id de la fila sobre la que se calcula el %; undefined = sin %. */
  base?: string;
  /** 0 = principal, 1 = "de ellas", 2 = desglose de una fila de nivel 1. */
  nivel?: 0 | 1 | 2;
  formato?: 'entero' | 'decimal';
  /** Celda adicional (Total gestiones en la sección de cantidad de gestiones). */
  extraId?: string;
  extraValor?: number;
  /** % ya calculado (en lugar de valor / base), p. ej. gestiones / cuentas de cada PD. */
  pct?: number;
  /** El % se muestra como máximo 100 % (en verde cuando lo pasa). */
  pctTope?: boolean;
  total?: boolean;
}

export interface Seccion {
  id: string;
  titulo: string;
  encabezados: string[];
  filas: Fila[];
  /** Filas que no van en la tabla, solo en la gráfica (cuentas según cantidad de gestiones: g0…g4). */
  barras?: Fila[];
}

export const ENCABEZADOS = ['Concepto', 'Cantidad', '%', 'Base del %'];
/** Sin columnas de %: solo cantidades. */
export const ENCABEZADOS_CANTIDAD = ['Concepto', 'Cantidad'];
export const ENCABEZADOS_GESTIONES = ['Concepto', 'Cuentas', '% de cuentas', 'Total gestiones'];
/** Gestiones por PD: el % va al final y es gestiones del PD / cuentas del PD. */
export const ENCABEZADOS_GESTIONES_PD = ['Concepto', 'Cuentas', 'Total gestiones', '% gestiones / cuentas'];

const contar = <T>(xs: T[], f: (x: T) => boolean) => xs.reduce((n, x) => n + (f(x) ? 1 : 0), 0);

export function construirSecciones(cuentas: CuentaCalculada[], p: Parametros): Seccion[] {
  const d = cuentas.filter((c) => c.llave !== '');
  const total = d.length;
  const secciones: Seccion[] = [];

  // 1 ─ Cuentas con fecha de gestión
  const conFg = contar(d, (c) => c.tiene_fecha_gestion);
  secciones.push({
    id: 'cobertura',
    titulo: 'Cuentas con fecha de gestión',
    encabezados: ENCABEZADOS,
    filas: [
      { id: 'total', concepto: 'Total de cuentas', valor: total, base: 'total', total: true },
      { id: 'con_fg', concepto: 'Con fecha de gestión', valor: conFg, base: 'total' },
      { id: 'sin_fg', concepto: 'Sin fecha de gestión', valor: total - conFg, base: 'total' },
    ],
  });

  // 2 ─ Cantidad de gestiones agrupadas por PD (1PD, 2PD, 3PD, 4PD…)
  const pdDe = (c: CuentaCalculada) => (c.pd ?? '').trim() || 'Sin PD';
  const pds = [...new Set(d.map(pdDe))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  const filasG: Fila[] = pds.map((pd): Fila => {
    const delPd = d.filter((c) => pdDe(c) === pd);
    const gestiones = delPd.reduce((s, c) => s + c.cantidad_gestiones, 0);
    return {
      id: `gpd:${pd}`, concepto: pd, valor: delPd.length,
      extraId: `tgpd:${pd}`, extraValor: gestiones, pct: delPd.length ? gestiones / delPd.length : 0, pctTope: true,
    };
  });
  const totalGestiones = d.reduce((s, c) => s + c.cantidad_gestiones, 0);
  filasG.push({
    id: 'g_total', concepto: 'Total', valor: total, total: true,
    extraId: 'tg_total', extraValor: totalGestiones, pct: total ? totalGestiones / total : 0, pctTope: true,
  });
  // Para la gráfica "Cuentas según cantidad de gestiones" (0, 1, 2, 3, 4 o más), fuera de la tabla.
  const barras: Fila[] = [0, 1, 2, 3].map((k): Fila => ({
    id: `g${k}`, concepto: k === 1 ? '1 gestión' : `${k} gestiones`, valor: contar(d, (c) => c.cantidad_gestiones === k),
  }));
  barras.push({ id: 'g4', concepto: '4 o más gestiones', valor: contar(d, (c) => c.cantidad_gestiones >= 4) });
  secciones.push({ id: 'gestiones', titulo: 'Cantidad de gestiones por PD', encabezados: ENCABEZADOS_GESTIONES_PD, filas: filasG, barras });

  // 3 ─ Cumplimiento de pagos
  const noCumple = (c: CuentaCalculada) => c.pagos !== null && c.pagos < p.umbralPagos;
  const nc = contar(d, noCumple);
  const ncFg = contar(d, (c) => noCumple(c) && c.tiene_fecha_gestion);
  const umbral = `${Math.round(p.umbralPagos * 100)} %`;
  secciones.push({
    id: 'pagos',
    titulo: `Cuentas que NO cumplen el ${umbral} de pagos`,
    encabezados: ENCABEZADOS,
    filas: [
      { id: 'nc', concepto: 'No cumplen (Pagos < umbral)', valor: nc, base: 'total' },
      { id: 'nc_fg', concepto: 'Con fecha de gestión', valor: ncFg, base: 'nc', nivel: 1 },
      { id: 'nc_sfg', concepto: 'Sin fecha de gestión', valor: nc - ncFg, base: 'nc', nivel: 1 },
      { id: 'si', concepto: 'Sí cumplen', valor: total - nc, base: 'total' },
    ],
  });

  // 4 ─ Corte <= fecha límite y correo
  const corte = (c: CuentaCalculada) => c.primera_cuota !== null && c.primera_cuota <= p.fechaLimiteCorte;
  const nCorte = contar(d, corte);
  const nCorteCorreo = contar(d, (c) => corte(c) && c.se_envio_correo);
  secciones.push({
    id: 'corte',
    titulo: 'Corte ≤ fecha límite y gestión por correo',
    encabezados: ENCABEZADOS,
    filas: [
      { id: 'corte', concepto: 'Cuentas con corte ≤ fecha límite', valor: nCorte, base: 'total' },
      { id: 'corte_correo', concepto: 'Gestionadas con correo', valor: nCorteCorreo, base: 'corte', nivel: 1 },
      { id: 'corte_sin', concepto: 'Sin correo', valor: nCorte - nCorteCorreo, base: 'corte', nivel: 1 },
    ],
  });

  // (La sección "Gestión comercial" de resumen.py requiere INPUT C, que todavía no se carga.)

  // 5 ─ Promesas en el rango [desde, hasta]
  const nProm = contar(d, (c) => c.promesa_en_rango);
  const nPromG = contar(d, (c) => c.promesa_en_rango && c.tiene_fecha_gestion);
  secciones.push({
    id: 'promesas',
    titulo: 'Promesas en el rango de fechas',
    encabezados: ENCABEZADOS,
    filas: [
      { id: 'prom', concepto: 'Cuentas con promesa en el rango', valor: nProm, base: 'total' },
      { id: 'prom_g', concepto: 'Gestionadas (con fecha de gestión)', valor: nPromG, base: 'prom', nivel: 1 },
      { id: 'prom_sg', concepto: 'Sin gestionar', valor: nProm - nPromG, base: 'prom', nivel: 1 },
    ],
  });

  // 6 ─ Promesas vencidas con visitas realizadas (Codigo Accion VCD / VOC)
  const nVenc = contar(d, (c) => c.estatus_promesa.toUpperCase() === 'VENCIDA');
  const nVencCod = contar(d, (c) => c.vencida_con_vcd_voc === true);
  // Una cuenta con gestiones VOC y VCD cuenta en las dos filas.
  const nVoc = contar(d, (c) => c.vencida_con_voc === true);
  const nVcd = contar(d, (c) => c.vencida_con_vcd === true);
  secciones.push({
    id: 'vencidas',
    titulo: 'Promesas vencidas con visitas realizadas',
    encabezados: ENCABEZADOS,
    filas: [
      { id: 'venc', concepto: 'Cuentas con promesa vencida', valor: nVenc, base: 'total' },
      { id: 'venc_cod', concepto: 'Con visitas', valor: nVencCod, base: 'venc', nivel: 1 },
      { id: 'venc_voc', concepto: 'VOC', valor: nVoc, base: 'venc_cod', nivel: 2 },
      { id: 'venc_vcd', concepto: 'VCD', valor: nVcd, base: 'venc_cod', nivel: 2 },
      { id: 'venc_sin', concepto: 'Sin visitas', valor: nVenc - nVencCod, base: 'venc', nivel: 1 },
    ],
  });

  // 7 ─ Pagos parciales por PD: Pagos mayor a 0 % y menor a 100 % (1.0 = 100 %; Pagos vacío no cuenta)
  const parciales = d.filter((c) => c.pagos !== null && c.pagos > 0 && c.pagos < 1);
  secciones.push({
    id: 'parciales',
    titulo: 'Cuentas con pago parcial por PD',
    encabezados: ENCABEZADOS_CANTIDAD,
    filas: [
      { id: 'parcial_cuentas', concepto: 'Total de cuentas', valor: total },
      ...pds.map((pd): Fila => ({ id: `parcial:${pd}`, concepto: `${pd} con pago parcial`, valor: contar(parciales, (c) => pdDe(c) === pd), nivel: 1 })),
      { id: 'parcial', concepto: 'Total con pago parcial (más de 0 % y menos de 100 %)', valor: parciales.length, total: true },
    ],
  });

  return secciones;
}

/** Diccionario id → valor (incluye las celdas extra), como `v` y `extra` en correo_txt.py. */
export function valoresPorId(secciones: Seccion[]): Record<string, number> {
  const v: Record<string, number> = {};
  for (const s of secciones) {
    for (const f of s.filas) {
      v[f.id] = f.valor;
      if (f.extraId !== undefined && f.extraValor !== undefined) v[f.extraId] = f.extraValor;
    }
  }
  return v;
}

/** Porcentaje de una fila sobre su base (null si no lleva %). */
export function porcentaje(fila: Fila, v: Record<string, number>): number | null {
  if (fila.pct !== undefined) return fila.pct;
  if (!fila.base) return null;
  const base = v[fila.base];
  return base ? fila.valor / base : 0;
}

/** Entero con separador de miles de punto: 1.234. */
export const fmtEntero = (n: number) => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Porcentaje con coma decimal: 70,7 %. */
export const fmtPct = (parte: number, base: number) =>
  `${(base ? (parte / base) * 100 : 0).toFixed(1).replace('.', ',')} %`;
