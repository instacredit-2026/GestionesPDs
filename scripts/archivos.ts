/**
 * Lectura de los archivos de la carpeta INPUT desde el disco (solo Node: lo usan cargar.ts y verificar.ts).
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import iconv from 'iconv-lite';
import * as XLSX from 'xlsx';
import { ErrorEntrada, parsearCuentas, parsearGestiones } from '../src/lib/lectura';
import { parsearCuentasMob, type CuentaMob } from '../src/lib/mob';
import type { Cuenta, Gestion, TipoCarga } from '../src/lib/tipos';

export const CARPETA_PROYECTO = path.resolve(import.meta.dirname, '..');
export const CARPETA_ENTRADA = path.join(CARPETA_PROYECTO, 'INPUT');
export const CARPETA_CUENTAS = path.join(CARPETA_ENTRADA, 'Listado de cuentas en PD');
export const CARPETA_GESTIONES = path.join(CARPETA_ENTRADA, 'GestionesMacroConsolidado');

export interface ArchivoEntrada {
  tipo: TipoCarga;
  ruta: string;
  nombre: string;
  /** "AAAA-MM-DD hh:mm:ss" tomada del nombre del archivo. */
  fecha: string;
  /** Solo archivos MOB: la etiqueta del nombre ("MOB2"). */
  mob?: string;
}

/** Archivos MOB: el nombre empieza con "MOB" y un número ("MOB2 Listados de cuentas 2026-10-31.xlsx"). */
const RE_MOB = /^(MOB\s*\d+)\b/i;
export const etiquetaMob = (nombre: string): string | null => RE_MOB.exec(nombre)?.[1].replace(/\s+/g, '').toUpperCase() ?? null;

/** "Listado de cuentas en PD 2026-11-20.xlsx" */
const RE_CUENTAS = /(\d{4})-(\d{2})-(\d{2})\.xlsx$/i;
/** "GestionMacroConsolidado_19112026093148.txt", "GestionesMacroPTY_09122026110320.txt" (ddmmaaaa[hhmmss]) */
const RE_GESTIONES = /_(\d{2})(\d{2})(\d{4})(?:(\d{2})(\d{2})(\d{2}))?\.txt$/i;

export function fechaEnNombre(nombre: string, tipo: TipoCarga): string | null {
  if (tipo === 'cuentas') {
    const m = RE_CUENTAS.exec(nombre);
    return m ? `${m[1]}-${m[2]}-${m[3]} 00:00:00` : null;
  }
  const m = RE_GESTIONES.exec(nombre);
  return m ? `${m[3]}-${m[2]}-${m[1]} ${m[4] ?? '00'}:${m[5] ?? '00'}:${m[6] ?? '00'}` : null;
}

/**
 * Lista los archivos de INPUT con fecha válida en el nombre (ignora temporales "~$" y archivos sin fecha).
 * mob = false (por defecto): los de PD, sin los MOB. mob = true: solo los MOB.
 */
export function listarArchivos(mob = false): { archivos: ArchivoEntrada[]; ignorados: string[] } {
  const archivos: ArchivoEntrada[] = [];
  const ignorados: string[] = [];
  for (const [tipo, carpeta] of [
    ['cuentas', CARPETA_CUENTAS],
    ['gestiones', CARPETA_GESTIONES],
  ] as const) {
    let nombres: string[] = [];
    try {
      nombres = readdirSync(carpeta);
    } catch {
      throw new ErrorEntrada(`No existe la carpeta ${carpeta}.`);
    }
    for (const nombre of nombres) {
      const ruta = path.join(carpeta, nombre);
      if (nombre.startsWith('~$') || !statSync(ruta).isFile()) continue;
      const etiqueta = etiquetaMob(nombre);
      if (Boolean(etiqueta) !== mob) continue;
      const fecha = fechaEnNombre(nombre, tipo);
      if (fecha) archivos.push({ tipo, ruta, nombre, fecha, ...(etiqueta ? { mob: etiqueta } : {}) });
      else ignorados.push(nombre);
    }
  }
  archivos.sort((a, b) => a.tipo.localeCompare(b.tipo) || a.fecha.localeCompare(b.fecha));
  return { archivos, ignorados };
}

/** Quita los bytes NUL y decodifica en UTF-8; si no es UTF-8 válido, en cp850 (DOS), como exporta el sistema. */
export function decodificar(bytes: Buffer): string {
  // Copia sin los NUL sobre un buffer ya reservado (bytes.filter arma un arreglo JS: no da para archivos de 100+ MB).
  const limpio = Buffer.allocUnsafe(bytes.length);
  let n = 0;
  for (let i = 0; i < bytes.length; i += 1) if (bytes[i] !== 0) limpio[n++] = bytes[i];
  return decodificarTexto(limpio.subarray(0, n));
}

function decodificarTexto(limpio: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(limpio);
  } catch {
    return iconv.decode(limpio, 'cp850');
  }
}

function leerBytes(ruta: string): Buffer {
  try {
    return readFileSync(ruta);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EBUSY' || code === 'EPERM') throw new ErrorEntrada(`No se pudo abrir ${ruta} (¿está abierto en Excel?).`);
    throw e;
  }
}

/** "incluir": filtro opcional por Llave (ver parsearGestiones). */
export function leerGestiones(
  a: ArchivoEntrada,
  incluir?: (llave: string) => boolean,
): { filas: Gestion[]; total: number; advertencias: string[] } {
  return parsearGestiones(decodificar(leerBytes(a.ruta)), a.nombre, a.fecha, '~', incluir);
}

function leerTabla(a: ArchivoEntrada): unknown[][] {
  const libro = XLSX.read(leerBytes(a.ruta), { type: 'buffer', cellDates: false });
  const hoja = libro.Sheets[libro.SheetNames[0]];
  return XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1, raw: true, defval: null, blankrows: false });
}

export function leerCuentas(a: ArchivoEntrada): { filas: Cuenta[]; advertencias: string[] } {
  return parsearCuentas(leerTabla(a), a.nombre, a.fecha.slice(0, 10));
}

export function leerCuentasMob(a: ArchivoEntrada): { filas: CuentaMob[]; advertencias: string[] } {
  return parsearCuentasMob(leerTabla(a), a.nombre);
}
