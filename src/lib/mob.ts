/**
 * Listado de cuentas MOB de una cosecha ("MOB2 Listados de cuentas AAAA-MM-DD.xlsx").
 * Tiene columnas distintas al listado de PD; su Llave es la columna "llave" (AVP17521), la misma que la
 * Llave de las gestiones (Credito AVP_17521 sin el "_"). Los listados anteriores traían esa columna como "credito":
 * se aceptan ambos nombres (sin importar mayúsculas).
 */

import { valorAFecha, valorAFechaHora } from './fechas';
import { ErrorEntrada, FECHA_PROMESA_RELLENO, normalizarLlave, validarColumnas, type Advertencias } from './lectura';

export const COLUMNAS_MOB = [
  'cosecha', 'nit', 'num_solicitud', 'primera_cuota', 'monto_pagare', 'MOB', 'dia', 'f_reporte', 'pais',
  'monto_colocado', 'cliente', 'cedula', 'tipo_credito', 'suc_origen', 'score', 'fecha_aprobado',
  'fecha_formalizado', 'categorizacion', 'MODALIDAD', 'Fecha Promesa', 'Pagos', 'CUOTA', 'Pago', 'DIFF',
] as const;

/** Nombres aceptados para la columna de la Llave, en orden de preferencia. */
const COLUMNAS_LLAVE = ['llave', 'credito'] as const;

/** Un archivo MOB cargado (tabla mob_cargas). */
export interface CargaMob {
  id: number;
  tipo: 'cuentas' | 'gestiones';
  mob: string;
  archivo: string;
  fecha_archivo: string;
  filas: number;
  filas_archivo: number;
  cargado_en: string;
}

/** Una fila del listado MOB (tabla mob_cuentas). */
export interface CuentaMob {
  fila: number;
  llave: string;
  cosecha: string | null;
  nit: string | null;
  num_solicitud: string | null;
  credito: string | null;
  primera_cuota: string | null;
  monto_pagare: number | null;
  mob: number | null;
  dia: number | null;
  f_reporte: string | null;
  pais: string | null;
  monto_colocado: number | null;
  cliente: string | null;
  cedula: string | null;
  tipo_credito: string | null;
  suc_origen: string | null;
  score: number | null;
  fecha_aprobado: string | null;
  fecha_formalizado: string | null;
  categorizacion: string | null;
  modalidad: string | null;
  fecha_promesa: string | null;
  pagos: number | null;
  cuota: number | null;
  pago: number | null;
  diff: number | null;
}

function texto(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  const t = String(valor).trim();
  return t === '' ? null : t;
}

function numero(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = typeof valor === 'number' ? valor : Number(String(valor).trim());
  return Number.isFinite(n) ? n : null;
}

/** Filas de la primera hoja del Excel MOB (primera fila = encabezado) → cuentas MOB. */
export function parsearCuentasMob(tabla: unknown[][], archivo: string): { filas: CuentaMob[] } & Advertencias {
  if (!tabla.length) throw new ErrorEntrada(`El archivo ${archivo} está vacío.`);
  const encabezado = tabla[0].map((c) => String(c ?? '').trim());
  validarColumnas(encabezado, COLUMNAS_MOB, 'Listado MOB', archivo);
  const posLlave = COLUMNAS_LLAVE.map((n) => encabezado.findIndex((c) => c.toLowerCase() === n)).find((i) => i >= 0);
  if (posLlave === undefined) {
    throw new ErrorEntrada(
      `Listado MOB (${archivo}) no tiene la columna "llave".\nColumnas encontradas: ${JSON.stringify(encabezado)}`,
    );
  }
  const pos = Object.fromEntries(COLUMNAS_MOB.map((c) => [c, encabezado.indexOf(c)])) as Record<(typeof COLUMNAS_MOB)[number], number>;

  const datos = tabla.slice(1).filter((fila) => fila.some((x) => x !== null && x !== undefined && x !== ''));
  const filas: CuentaMob[] = datos.map((fila, i) => {
    const v = (c: (typeof COLUMNAS_MOB)[number]) => fila[pos[c]] ?? null;
    const promesa = valorAFecha(v('Fecha Promesa'));
    const llave = texto(fila[posLlave]);
    return {
      fila: i,
      llave: normalizarLlave(llave?.replaceAll('_', '') ?? null),
      cosecha: valorAFecha(v('cosecha')),
      nit: texto(v('nit')),
      num_solicitud: texto(v('num_solicitud')),
      credito: llave, // valor tal como viene en el archivo
      primera_cuota: valorAFecha(v('primera_cuota')),
      monto_pagare: numero(v('monto_pagare')),
      mob: numero(v('MOB')),
      dia: numero(v('dia')),
      f_reporte: valorAFecha(v('f_reporte')),
      pais: texto(v('pais')),
      monto_colocado: numero(v('monto_colocado')),
      cliente: texto(v('cliente')),
      cedula: texto(v('cedula')),
      tipo_credito: texto(v('tipo_credito')),
      suc_origen: texto(v('suc_origen')),
      score: numero(v('score')),
      fecha_aprobado: valorAFechaHora(v('fecha_aprobado')),
      fecha_formalizado: valorAFechaHora(v('fecha_formalizado')),
      categorizacion: texto(v('categorizacion')),
      modalidad: texto(v('MODALIDAD')),
      fecha_promesa: promesa === FECHA_PROMESA_RELLENO ? null : promesa, // 1990-01-01 = sin promesa
      pagos: numero(v('Pagos')),
      cuota: numero(v('CUOTA')),
      pago: numero(v('Pago')),
      diff: numero(v('DIFF')),
    };
  });

  const advertencias: string[] = [];
  const sinLlave = filas.filter((c) => c.llave === '').length;
  if (sinLlave) advertencias.push(`${sinLlave} fila(s) sin llave.`);
  const vistas = new Map<string, number>();
  for (const c of filas) if (c.llave) vistas.set(c.llave, (vistas.get(c.llave) ?? 0) + 1);
  const duplicadas = [...vistas].filter(([, n]) => n > 1).map(([k]) => k);
  if (duplicadas.length) advertencias.push(`${duplicadas.length} llave(s) duplicada(s): ${duplicadas.slice(0, 20).join(', ')}`);
  return { filas, advertencias };
}
