/**
 * Lectura de los archivos de la carpeta INPUT desde el disco (solo Node: lo usan cargar.ts y verificar.ts).
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import iconv from 'iconv-lite';
import * as XLSX from 'xlsx';
import { ErrorEntrada, parsearCuentas, parsearGestiones } from '../src/lib/lectura';
import { parsearBitacora, parsearLlamadas, tablaDeCsv, type Formalizada, type Llamada } from '../src/lib/bienvenida';
import { parsearCuentasMob, type CuentaMob } from '../src/lib/mob';
import type { Cuenta, Gestion, TipoCarga } from '../src/lib/tipos';

export const CARPETA_PROYECTO = path.resolve(import.meta.dirname, '..');
export const CARPETA_ENTRADA = path.join(CARPETA_PROYECTO, 'INPUT');
/** Los listados y las gestiones van en subcarpetas; lo que esté suelto en la carpeta principal no se lee. */
export const CARPETA_LISTADOS = path.join(CARPETA_ENTRADA, 'Listado de cuentas en PD');
export const CARPETA_CUENTAS = path.join(CARPETA_LISTADOS, 'Listado de cuentas PD Actual');
/** Listado del cierre anterior: lo lee la carga con limpieza. */
export const CARPETA_CUENTAS_CIERRE = path.join(CARPETA_LISTADOS, 'Listado de cuentas PD cierre anterior');
export const CARPETA_CUENTAS_MOB = path.join(CARPETA_LISTADOS, 'Listado de cuentas MOB');
export const CARPETA_MACRO = path.join(CARPETA_ENTRADA, 'GestionesMacroConsolidado');
export const CARPETA_GESTIONES = path.join(CARPETA_MACRO, 'Gestiones PD Actual');
/** Gestiones del cierre anterior: las lee la carga con limpieza. */
export const CARPETA_GESTIONES_CIERRE = path.join(CARPETA_MACRO, 'Gestiones PD cierre anterior');
export const CARPETA_GESTIONES_MOB = path.join(CARPETA_MACRO, 'Gestiones MOB');
export const CARPETA_BIENVENIDA = path.join(CARPETA_ENTRADA, 'Llamada Bienvenida');

export interface ArchivoEntrada {
  tipo: TipoCarga;
  ruta: string;
  nombre: string;
  /** "AAAA-MM-DD hh:mm:ss" tomada del nombre del archivo. */
  fecha: string;
  /** Solo archivos MOB: la etiqueta, siempre "MOB". */
  mob?: string;
}

/** Archivos MOB: el nombre empieza con "MOB" ("MOB Listados de cuentas 2026-10-31.xlsx"). Si trae número ("MOB2 …")
 * se acepta, pero no cuenta: todos son el mismo MOB. */
const RE_MOB = /^MOB\s*\d*\b/i;
export const etiquetaMob = (nombre: string): string | null => (RE_MOB.test(nombre) ? 'MOB' : null);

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

/** Archivos de una carpeta, sin subcarpetas ni temporales "~$". */
function nombresEn(carpeta: string): string[] {
  let nombres: string[];
  try {
    nombres = readdirSync(carpeta);
  } catch {
    throw new ErrorEntrada(`No existe la carpeta ${carpeta}.`);
  }
  return nombres.filter((n) => !n.startsWith('~$') && statSync(path.join(carpeta, n)).isFile());
}

/** Avisa de los archivos que quedaron fuera de su subcarpeta (no se leen). */
function avisarMalUbicados(): void {
  const avisar = (carpeta: string, nombres: string[]) => {
    if (!nombres.length) return;
    console.warn(`  ⚠ No se leen (mal ubicados en "${path.basename(carpeta)}"; muévalos a su subcarpeta): ${nombres.join(', ')}`);
  };
  for (const c of [CARPETA_LISTADOS, CARPETA_MACRO]) avisar(c, nombresEn(c));
  for (const c of [CARPETA_CUENTAS, CARPETA_GESTIONES, CARPETA_CUENTAS_CIERRE, CARPETA_GESTIONES_CIERRE]) avisar(c, nombresEn(c).filter((n) => etiquetaMob(n)));
  for (const c of [CARPETA_CUENTAS_MOB, CARPETA_GESTIONES_MOB]) avisar(c, nombresEn(c).filter((n) => !etiquetaMob(n)));
}

/** De qué subcarpetas se toman los archivos: PD Actual (incremental), PD cierre anterior (limpieza) o MOB. */
export type Origen = 'actual' | 'cierre' | 'mob';
export const CARPETAS: Record<Origen, Record<TipoCarga, string>> = {
  actual: { cuentas: CARPETA_CUENTAS, gestiones: CARPETA_GESTIONES },
  cierre: { cuentas: CARPETA_CUENTAS_CIERRE, gestiones: CARPETA_GESTIONES_CIERRE },
  mob: { cuentas: CARPETA_CUENTAS_MOB, gestiones: CARPETA_GESTIONES_MOB },
};

/**
 * Lista los archivos de INPUT con fecha válida en el nombre (ignora temporales "~$" y archivos sin fecha).
 * Solo los de las subcarpetas del origen indicado (por defecto, "PD Actual").
 */
export function listarArchivos(origen: Origen = 'actual'): { archivos: ArchivoEntrada[]; ignorados: string[] } {
  const archivos: ArchivoEntrada[] = [];
  const ignorados: string[] = [];
  avisarMalUbicados();
  for (const tipo of ['cuentas', 'gestiones'] as const) {
    const carpeta = CARPETAS[origen][tipo];
    for (const nombre of nombresEn(carpeta)) {
      const ruta = path.join(carpeta, nombre);
      const etiqueta = etiquetaMob(nombre);
      if (Boolean(etiqueta) !== (origen === 'mob')) continue;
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

function leerTabla(a: { ruta: string }): unknown[][] {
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

// ───────────── Llamada de bienvenida ─────────────

export interface ArchivoBienvenida {
  ruta: string;
  nombre: string;
}

/** Última fecha AAAA-MM-DD del nombre ("Bitacoras Formalizada 2026-12-01-2026-12-16.xlsx" → 2026-12-16). */
const ultimaFecha = (nombre: string) => nombre.match(/\d{4}-\d{2}-\d{2}/g)?.at(-1) ?? '';

/**
 * Archivos más recientes de INPUT/Llamada Bienvenida: la bitácora (nombre empieza con "Bitacora", .xlsx) y las
 * gestiones de llamadas (nombre empieza con "Gestiones", .csv o .xlsx). Más reciente = última fecha del nombre
 * y, a igual fecha, el modificado más tarde.
 */
export function archivosBienvenida(): { bitacora: ArchivoBienvenida | null; llamadas: ArchivoBienvenida | null; ignorados: string[] } {
  let nombres: string[];
  try {
    nombres = readdirSync(CARPETA_BIENVENIDA);
  } catch {
    throw new ErrorEntrada(`No existe la carpeta ${CARPETA_BIENVENIDA}.`);
  }
  const archivos = nombres
    .filter((n) => !n.startsWith('~$') && statSync(path.join(CARPETA_BIENVENIDA, n)).isFile())
    .map((nombre) => {
      const ruta = path.join(CARPETA_BIENVENIDA, nombre);
      return { ruta, nombre, orden: `${ultimaFecha(nombre)} ${statSync(ruta).mtime.toISOString()}` };
    })
    .sort((a, b) => a.orden.localeCompare(b.orden));
  const bitacoras = archivos.filter((a) => /^bit[aá]cora/i.test(a.nombre) && /\.xlsx$/i.test(a.nombre));
  const llamadas = archivos.filter((a) => /^gesti[oó]n/i.test(a.nombre) && /\.(csv|xlsx)$/i.test(a.nombre));
  const usados = new Set([...bitacoras, ...llamadas]);
  const quitar = ({ ruta, nombre }: { ruta: string; nombre: string }) => ({ ruta, nombre });
  return {
    bitacora: bitacoras.length ? quitar(bitacoras.at(-1)!) : null,
    llamadas: llamadas.length ? quitar(llamadas.at(-1)!) : null,
    ignorados: archivos.filter((a) => !usados.has(a)).map((a) => a.nombre),
  };
}

export function leerBitacora(a: ArchivoBienvenida): { filas: Formalizada[]; advertencias: string[] } {
  return parsearBitacora(leerTabla(a), a.nombre);
}

export function leerLlamadas(a: ArchivoBienvenida): { filas: Llamada[]; advertencias: string[] } {
  const tabla = /\.csv$/i.test(a.nombre) ? tablaDeCsv(decodificar(leerBytes(a.ruta))) : leerTabla(a);
  return parsearLlamadas(tabla, a.nombre);
}
