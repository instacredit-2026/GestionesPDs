/**
 * Llamada de bienvenida: cuentas formalizadas (Bitácora de formalizadas, .xlsx) vs llamadas hechas
 * (Gestiones Llamadas, .csv con ";"). Se cruzan por número de solicitud.
 *
 * Todo se calcula en local (scripts/cargar-bienvenida.ts); a Supabase solo sube el ResumenBienvenida, que no
 * trae nombres, cédulas, teléfonos ni números de solicitud: solo cantidades y montos agrupados.
 */

import { valorAFecha, valorAFechaHora } from './fechas';
import { ErrorEntrada, validarColumnas, type Advertencias } from './lectura';

export const COLUMNAS_BITACORA = ['Fecha_Formalizado', '# de solicitud', 'Suc_Origen', 'Medio_Captacion', 'Categorizacion', 'Monto_Colocado'] as const;
export const COLUMNAS_LLAMADAS = ['NUMERO DE SOLICITUD', 'ESTATUS DE LLAMADA', 'Hora Intento'] as const;

/** Estatus de llamada que cuenta como "no se habló con el cliente". */
const SIN_CONTACTO = /NO\s*CONTESTA/i;
const SIN_DATO = '(Sin dato)';

export interface Formalizada {
  solicitud: string;
  fecha: string | null; // AAAA-MM-DD
  sucursal: string;
  medio: string;
  categoria: string;
  monto: number;
}

export interface Llamada {
  solicitud: string;
  estatus: string;
  hora: string | null; // AAAA-MM-DD hh:mm:ss
}

/** Una fila de agrupación (sucursal, medio, categoría o día). */
export interface GrupoBienvenida {
  clave: string;
  cuentas: number;
  gestionadas: number;
  contactadas: number;
  monto: number;
  montoGestionado: number;
}

export interface ResumenBienvenida {
  version: 1;
  /** Fecha de formalización más antigua y más reciente de la bitácora. */
  formalizacion: { desde: string; hasta: string } | null;
  /** Primer y último intento de llamada del archivo de gestiones. */
  llamadas: { desde: string; hasta: string } | null;
  totales: {
    cuentas: number;
    monto: number;
    /** Solicitudes distintas en Gestiones Llamadas (todas, estén o no en la bitácora). */
    solicitudesLlamadas: number;
    /** Intentos de llamada (filas del archivo de gestiones). */
    gestiones: number;
    gestionadas: number;
    sinGestion: number;
    contactadas: number;
    montoGestionado: number;
    /** Intentos de llamada a cuentas de la bitácora. */
    gestionesFormalizadas: number;
    /** Solicitudes llamadas que no están en la bitácora (p. ej. formalizadas antes del período). */
    solicitudesFuera: number;
    gestionesFuera: number;
    /**
     * Corte de llamadas: última fecha de formalización con al menos una cuenta llamada. Las formalizadas después
     * todavía no tocaba llamarlas cuando se exportó el archivo de llamadas.
     */
    corte: string | null;
    cuentasHastaCorte: number;
    gestionadasHastaCorte: number;
  };
  porSucursal: GrupoBienvenida[];
  porMedio: GrupoBienvenida[];
  porCategoria: GrupoBienvenida[];
  porFecha: GrupoBienvenida[];
  /** Por estatus de llamada: intentos y cuentas cuyo último intento tuvo ese estatus (solo cuentas de la bitácora). */
  porEstatus: { estatus: string; intentos: number; ultimo: number }[];
  /** Cuentas de la bitácora según cantidad de intentos: 0, 1, 2, 3+. */
  intentos: { etiqueta: string; cuentas: number }[];
}

// ───────────────────────────── lectura ─────────────────────────────

function texto(valor: unknown): string {
  return valor === null || valor === undefined ? '' : String(valor).trim();
}

/** Número de solicitud como texto: sin espacios ni ".0" (Excel lo trae como número). */
export function normalizarSolicitud(valor: unknown): string {
  const t = texto(valor).toUpperCase();
  return /^\d+\.0+$/.test(t) ? t.replace(/\.0+$/, '') : t;
}

function numero(valor: unknown): number {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0;
  const t = texto(valor).replace(/[$\s]/g, '').replace(/,/g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}

/** Filas de la primera hoja de la bitácora (primera fila = encabezado). */
export function parsearBitacora(tabla: unknown[][], archivo: string): { filas: Formalizada[] } & Advertencias {
  if (!tabla.length) throw new ErrorEntrada(`El archivo ${archivo} está vacío.`);
  const encabezado = tabla[0].map((c) => texto(c));
  validarColumnas(encabezado, COLUMNAS_BITACORA, 'Bitácora de formalizadas', archivo);
  const pos = (c: (typeof COLUMNAS_BITACORA)[number]) => encabezado.indexOf(c); // Suc_Origen viene repetida: se usa la primera
  const datos = tabla.slice(1).filter((fila) => fila.some((x) => texto(x) !== ''));
  const filas = datos.map((fila) => ({
    solicitud: normalizarSolicitud(fila[pos('# de solicitud')]),
    fecha: valorAFecha(fila[pos('Fecha_Formalizado')]),
    sucursal: texto(fila[pos('Suc_Origen')]) || SIN_DATO,
    medio: texto(fila[pos('Medio_Captacion')]) || SIN_DATO,
    categoria: texto(fila[pos('Categorizacion')]) || SIN_DATO,
    monto: numero(fila[pos('Monto_Colocado')]),
  }));

  const advertencias: string[] = [];
  const sinSolicitud = filas.filter((f) => !f.solicitud).length;
  if (sinSolicitud) advertencias.push(`${sinSolicitud} fila(s) sin número de solicitud (no se cruzan con las llamadas).`);
  const sinFecha = filas.filter((f) => !f.fecha).length;
  if (sinFecha) advertencias.push(`${sinFecha} fila(s) sin Fecha_Formalizado válida.`);
  const vistas = new Set<string>();
  let duplicadas = 0;
  for (const f of filas) {
    if (f.solicitud && vistas.has(f.solicitud)) duplicadas += 1;
    vistas.add(f.solicitud);
  }
  if (duplicadas) advertencias.push(`${duplicadas} número(s) de solicitud repetido(s): cada fila cuenta como una cuenta.`);
  return { filas, advertencias };
}

/** Separa una línea de CSV respetando comillas dobles. */
function partirLinea(linea: string, sep: string): string[] {
  const campos: string[] = [];
  let actual = '';
  let comillas = false;
  for (let i = 0; i < linea.length; i += 1) {
    const c = linea[i];
    if (comillas) {
      if (c === '"' && linea[i + 1] === '"') {
        actual += '"';
        i += 1;
      } else if (c === '"') comillas = false;
      else actual += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) {
      campos.push(actual);
      actual = '';
    } else actual += c;
  }
  campos.push(actual);
  return campos;
}

/** Texto del CSV de Gestiones Llamadas → tabla (separador ";" o ","; se detecta en el encabezado). */
export function tablaDeCsv(contenido: string): string[][] {
  const lineas = contenido.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (!lineas.length) return [];
  const sep = lineas[0].includes(';') ? ';' : ',';
  return lineas.map((l) => partirLinea(l, sep));
}

/** Filas del archivo de Gestiones Llamadas (primera fila = encabezado): un intento de llamada por fila. */
export function parsearLlamadas(tabla: unknown[][], archivo: string): { filas: Llamada[] } & Advertencias {
  if (!tabla.length) throw new ErrorEntrada(`El archivo ${archivo} está vacío.`);
  const encabezado = tabla[0].map((c) => texto(c));
  validarColumnas(encabezado, COLUMNAS_LLAMADAS, 'Gestiones Llamadas', archivo);
  const pos = (c: (typeof COLUMNAS_LLAMADAS)[number]) => encabezado.indexOf(c);
  const datos = tabla.slice(1).filter((fila) => fila.some((x) => texto(x) !== ''));
  const filas = datos.map((fila) => ({
    solicitud: normalizarSolicitud(fila[pos('NUMERO DE SOLICITUD')]),
    estatus: texto(fila[pos('ESTATUS DE LLAMADA')]).toUpperCase() || SIN_DATO,
    hora: valorAFechaHora(fila[pos('Hora Intento')]),
  }));
  const advertencias: string[] = [];
  const sinSolicitud = filas.filter((f) => !f.solicitud).length;
  if (sinSolicitud) advertencias.push(`${sinSolicitud} llamada(s) sin número de solicitud (no se cuentan).`);
  const sinHora = filas.filter((f) => !f.hora).length;
  if (sinHora) advertencias.push(`${sinHora} llamada(s) sin Hora Intento válida.`);
  return { filas: filas.filter((f) => f.solicitud), advertencias };
}

// ───────────────────────────── cálculo ─────────────────────────────

function rango(valores: (string | null)[]): { desde: string; hasta: string } | null {
  const v = valores.filter((x): x is string => !!x).sort();
  return v.length ? { desde: v[0], hasta: v[v.length - 1] } : null;
}

function agrupar(cuentas: Formalizada[], clave: (c: Formalizada) => string, gestionada: (c: Formalizada) => boolean, contactada: (c: Formalizada) => boolean): Map<string, GrupoBienvenida> {
  const grupos = new Map<string, GrupoBienvenida>();
  for (const c of cuentas) {
    const k = clave(c);
    const g = grupos.get(k) ?? { clave: k, cuentas: 0, gestionadas: 0, contactadas: 0, monto: 0, montoGestionado: 0 };
    g.cuentas += 1;
    g.monto += c.monto;
    if (gestionada(c)) {
      g.gestionadas += 1;
      g.montoGestionado += c.monto;
    }
    if (contactada(c)) g.contactadas += 1;
    grupos.set(k, g);
  }
  return grupos;
}

const porMonto = (a: GrupoBienvenida, b: GrupoBienvenida) => b.monto - a.monto || a.clave.localeCompare(b.clave);

export function calcularBienvenida(cuentas: Formalizada[], llamadas: Llamada[]): ResumenBienvenida {
  const solicitudes = new Set(cuentas.map((c) => c.solicitud).filter(Boolean));

  // Intentos por solicitud, ordenados por hora (para saber el último estatus).
  const porSolicitud = new Map<string, Llamada[]>();
  for (const l of llamadas) porSolicitud.set(l.solicitud, [...(porSolicitud.get(l.solicitud) ?? []), l]);
  for (const ls of porSolicitud.values()) ls.sort((a, b) => (a.hora ?? '').localeCompare(b.hora ?? ''));

  const intentosDe = (c: Formalizada) => (c.solicitud ? (porSolicitud.get(c.solicitud) ?? []) : []);
  const gestionada = (c: Formalizada) => intentosDe(c).length > 0;
  const contactada = (c: Formalizada) => intentosDe(c).some((l) => !SIN_CONTACTO.test(l.estatus));

  const gestionadas = cuentas.filter(gestionada);
  const corte = gestionadas.reduce<string | null>((m, c) => (c.fecha && (!m || c.fecha > m) ? c.fecha : m), null);
  const hastaCorte = cuentas.filter((c) => corte !== null && c.fecha !== null && c.fecha <= corte);
  const fuera = [...porSolicitud.keys()].filter((s) => !solicitudes.has(s));

  // Estatus: intentos de cuentas de la bitácora y último estatus de cada cuenta gestionada.
  const estatus = new Map<string, { estatus: string; intentos: number; ultimo: number }>();
  const fila = (e: string) => estatus.get(e) ?? { estatus: e, intentos: 0, ultimo: 0 };
  const vistas = new Set<string>();
  for (const c of gestionadas) {
    if (vistas.has(c.solicitud)) continue; // solicitud repetida en la bitácora: sus llamadas se cuentan una vez
    vistas.add(c.solicitud);
    const ls = intentosDe(c);
    for (const l of ls) estatus.set(l.estatus, { ...fila(l.estatus), intentos: fila(l.estatus).intentos + 1 });
    const ultimo = ls[ls.length - 1].estatus;
    estatus.set(ultimo, { ...fila(ultimo), ultimo: fila(ultimo).ultimo + 1 });
  }

  const cubos = [0, 0, 0, 0];
  for (const c of cuentas) cubos[Math.min(intentosDe(c).length, 3)] += 1;

  const suma = (xs: Formalizada[]) => xs.reduce((a, c) => a + c.monto, 0);
  const grupos = (clave: (c: Formalizada) => string) => [...agrupar(cuentas, clave, gestionada, contactada).values()];

  return {
    version: 1,
    formalizacion: rango(cuentas.map((c) => c.fecha)),
    llamadas: rango(llamadas.map((l) => l.hora)),
    totales: {
      cuentas: cuentas.length,
      monto: suma(cuentas),
      solicitudesLlamadas: porSolicitud.size,
      gestiones: llamadas.length,
      gestionadas: gestionadas.length,
      sinGestion: cuentas.length - gestionadas.length,
      contactadas: cuentas.filter(contactada).length,
      montoGestionado: suma(gestionadas),
      gestionesFormalizadas: [...vistas].reduce((a, s) => a + (porSolicitud.get(s)?.length ?? 0), 0),
      solicitudesFuera: fuera.length,
      gestionesFuera: fuera.reduce((a, s) => a + porSolicitud.get(s)!.length, 0),
      corte,
      cuentasHastaCorte: hastaCorte.length,
      gestionadasHastaCorte: hastaCorte.filter(gestionada).length,
    },
    porSucursal: grupos((c) => c.sucursal).sort(porMonto),
    porMedio: grupos((c) => c.medio).sort(porMonto),
    porCategoria: grupos((c) => c.categoria).sort(porMonto),
    porFecha: grupos((c) => c.fecha ?? SIN_DATO).sort((a, b) => a.clave.localeCompare(b.clave)),
    porEstatus: [...estatus.values()].sort((a, b) => b.intentos - a.intentos),
    intentos: [
      { etiqueta: 'Sin llamada', cuentas: cubos[0] },
      { etiqueta: '1 intento', cuentas: cubos[1] },
      { etiqueta: '2 intentos', cuentas: cubos[2] },
      { etiqueta: '3 o más', cuentas: cubos[3] },
    ],
  };
}
