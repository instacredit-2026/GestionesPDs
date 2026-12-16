/**
 * Columnas calculadas por cuenta (port de resumen_cuentas/calculos.py; reglas en COLUMNAS_CALCULADAS.md).
 */

import { ErrorEntrada } from './lectura';
import { sumarDias } from './fechas';
import type { Cuenta, Gestion, Parametros } from './tipos';

export const PARAMETROS_DEFECTO: Omit<Parametros, 'fechaPromesa'> = {
  fechaLimiteCorte: '2026-12-15',
  diasPromesa: 2, // hoy y mañana
  umbralPagos: 1.0,
  patronCorreo: 'correo|e-?mail|@',
};

export const CODIGOS_VENCIDA = ['VCD', 'VOC'];

export interface CuentaCalculada extends Cuenta {
  /** Número de gestiones con esa Llave (0 si no tiene). */
  cantidad_gestiones: number;
  /** Fecha Completa de la primera gestión de la cuenta, en el orden original del archivo. */
  fecha_gestion: string | null;
  tiene_fecha_gestion: boolean;
  /** Alguna gestión menciona un correo en Comentarios (o trae "¿Se envió correo?" = SI). */
  se_envio_correo: boolean;
  /** Comentario de la primera gestión que cumplió la regla del correo. */
  comentario_correo: string | null;
  no_cumple_pagos: boolean;
  corte_menor_igual: boolean;
  promesa_fecha: string | null;
  promesa_en_rango: boolean;
  /** Solo si Estatus Promesa = Vencida: alguna gestión con Codigo Accion VCD/VOC. null si no está vencida. */
  vencida_con_vcd_voc: boolean | null;
  /** Solo si Estatus Promesa = Vencida: alguna gestión con Codigo Accion VCD. null si no está vencida. */
  vencida_con_vcd: boolean | null;
  /** Solo si Estatus Promesa = Vencida: alguna gestión con Codigo Accion VOC. null si no está vencida. */
  vencida_con_voc: boolean | null;
}

export interface ResultadoCalculo {
  cuentas: CuentaCalculada[];
  /** Gestiones de las Llaves del listado, en el orden original. */
  gestionesDelListado: Gestion[];
  /** Gestiones cuya Llave no está en el listado (se ignoran). */
  gestionesIgnoradas: number;
  /** Cuentas con gestiones cuya primera gestión no trae Fecha Completa válida. */
  sinFechaCompleta: number;
}

/** Último día del rango de promesas (inclusive). */
export function fechaPromesaFin(p: Parametros): string {
  return sumarDias(p.fechaPromesa, p.diasPromesa - 1);
}

export function compilarPatron(patron: string): RegExp {
  try {
    return new RegExp(patron, 'i');
  } catch (e) {
    throw new ErrorEntrada(`El patrón de correo no es una expresión regular válida: "${patron}" (${(e as Error).message})`);
  }
}

/** Marca las gestiones que indican envío de correo: columna explícita (valor SI) si existe; si no, el patrón. */
function marcarCorreo(gestiones: Gestion[], patron: string): (g: Gestion) => boolean {
  if (gestiones.some((g) => g.se_envio_correo_explicito !== null)) {
    return (g) => (g.se_envio_correo_explicito ?? '').trim().toUpperCase() === 'SI';
  }
  const regex = compilarPatron(patron);
  return (g) => regex.test(g.comentarios ?? '');
}

export function calcularColumnas(cuentas: Cuenta[], gestiones: Gestion[], p: Parametros): ResultadoCalculo {
  const llavesValidas = new Set(cuentas.filter((c) => c.llave !== '').map((c) => c.llave));
  // Orden original: por archivo (fecha de corte) y, dentro de cada archivo, por posición.
  const ordenadas = [...gestiones].sort((a, b) => a.fecha_corte.localeCompare(b.fecha_corte) || a.orden - b.orden);
  const g = ordenadas.filter((x) => llavesValidas.has(x.llave));

  const conteo = new Map<string, number>();
  const primera = new Map<string, Gestion>();
  const comentarioCorreo = new Map<string, string>();
  const llavesConCodigo = new Set<string>();
  const llavesVcd = new Set<string>();
  const llavesVoc = new Set<string>();
  const esCorreo = marcarCorreo(g, p.patronCorreo);

  for (const x of g) {
    conteo.set(x.llave, (conteo.get(x.llave) ?? 0) + 1);
    if (!primera.has(x.llave)) primera.set(x.llave, x);
    if (!comentarioCorreo.has(x.llave) && esCorreo(x)) comentarioCorreo.set(x.llave, x.comentarios);
    const codigo = (x.codigo_accion ?? '').trim().toUpperCase();
    if (CODIGOS_VENCIDA.includes(codigo)) llavesConCodigo.add(x.llave);
    if (codigo === 'VCD') llavesVcd.add(x.llave);
    if (codigo === 'VOC') llavesVoc.add(x.llave);
  }

  const desde = p.fechaPromesa;
  const hasta = fechaPromesaFin(p);
  let sinFechaCompleta = 0;

  const resultado = cuentas.map((c): CuentaCalculada => {
    const cantidad = conteo.get(c.llave) ?? 0;
    const fechaGestion = primera.get(c.llave)?.fecha_completa ?? null;
    if (cantidad > 0 && fechaGestion === null) sinFechaCompleta += 1;
    const promesa = c.fecha_promesa;
    const vencida = c.estatus_promesa.toUpperCase() === 'VENCIDA';
    return {
      ...c,
      cantidad_gestiones: cantidad,
      fecha_gestion: fechaGestion,
      tiene_fecha_gestion: fechaGestion !== null,
      se_envio_correo: comentarioCorreo.has(c.llave),
      comentario_correo: comentarioCorreo.get(c.llave) ?? null,
      no_cumple_pagos: c.pagos !== null && c.pagos < p.umbralPagos, // Pagos vacío no marca "no cumple"
      corte_menor_igual: c.primera_cuota !== null && c.primera_cuota <= p.fechaLimiteCorte, // por día
      promesa_fecha: promesa,
      promesa_en_rango: promesa !== null && promesa >= desde && promesa <= hasta,
      vencida_con_vcd_voc: vencida ? llavesConCodigo.has(c.llave) : null,
      vencida_con_vcd: vencida ? llavesVcd.has(c.llave) : null,
      vencida_con_voc: vencida ? llavesVoc.has(c.llave) : null,
    };
  });

  return {
    cuentas: resultado,
    gestionesDelListado: g,
    gestionesIgnoradas: ordenadas.length - g.length,
    sinFechaCompleta,
  };
}
