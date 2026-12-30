/**
 * Sube a Supabase los archivos de la carpeta INPUT (listados de cuentas y archivos de gestiones).
 *
 * Los listados están en "INPUT/Listado de cuentas en PD" y las gestiones en "INPUT/GestionesMacroConsolidado":
 *   carga con limpieza  →  subcarpetas "Listado de cuentas PD cierre anterior" y "Gestiones PD cierre anterior"
 *   carga incremental   →  subcarpetas "Listado de cuentas PD Actual" y "Gestiones PD Actual"
 * Las subcarpetas "MOB" no se leen aquí.
 *
 * Los datos se ACUMULAN por día: la fecha de cada archivo se toma de su nombre
 * ("Listado de cuentas en PD 2026-12-11.xlsx", "GestionMacroConsolidado_11122026110401.txt").
 * Cada tipo (listado de cuentas y gestiones) se elige por separado:
 *
 *   npm run cargar -- --limpiar        CARGA CON LIMPIEZA: borra TODO lo de Supabase y sube el archivo de fecha
 *                                      MÁS ANTIGUA de cada tipo del cierre anterior (pide confirmación; --si la
 *                                      omite). Si falta el listado o las gestiones, no borra nada
 *   npm run cargar                     CARGA INCREMENTAL: sube los archivos con fecha MÁS RECIENTE que el último
 *                                      ya cargado de su tipo (si hay varios pendientes, todos, en orden de fecha);
 *                                      no borra nada. Los de fecha anterior a lo cargado se ignoran.
 *   npm run cargar -- --forzar         además vuelve a subir el último archivo ya cargado de cada tipo
 *   npm run cargar -- --validar        solo lee y valida los archivos de "PD Actual", sin conectarse a Supabase
 *                                      (con --limpiar --validar, los de "cierre anterior")
 *   npm run cargar -- "Listado de cuentas en PD 2026-12-09.xlsx"   sube los archivos nombrados, sin otra regla
 *
 * En Supabase queda a lo sumo un archivo de cada tipo por día: si llega otro del mismo tipo y día, reemplaza
 * al anterior de ese día (gana el de hora más reciente en el nombre).
 *
 * FILTRO: de cada archivo de gestiones solo se suben las gestiones de cuentas que están en el Listado de cuentas
 * en PD de su día de gestión (Fecha Actividad; regla en src/lib/listados.ts). Las demás se descartan para no
 * ocupar espacio. Por eso los listados se cargan antes que las gestiones, y sin listado no se suben gestiones.
 *
 * Usa SUPABASE_SERVICE_ROLE_KEY del archivo .env (nunca se envía al navegador).
 */

import 'dotenv/config';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ErrorEntrada } from '../src/lib/lectura';
import { listadoCercano } from '../src/lib/listados';
import type { Gestion, TipoCarga } from '../src/lib/tipos';
import { CARPETAS, leerCuentas, leerGestiones, listarArchivos, type ArchivoEntrada } from './archivos';

const LOTE = 500;

const args = process.argv.slice(2);
const limpiar = args.includes('--limpiar');
const sinPreguntar = args.includes('--si');
const forzar = args.includes('--forzar');
const soloValidar = args.includes('--validar');
/** La limpieza carga el cierre anterior; la incremental, lo actual. */
const carpetas = CARPETAS[limpiar ? 'cierre' : 'actual'];
const nombres = args.filter((a) => !a.startsWith('--'));

interface CargaExistente {
  id: number;
  tipo: TipoCarga;
  archivo: string;
  fecha_archivo: string;
}

const dia = (fecha: string) => fecha.slice(0, 10);
/** Postgres devuelve "2026-12-07T08:27:04"; los nombres de archivo dan "2026-12-07 08:27:04". */
const normalizar = (fecha: string) => fecha.replace('T', ' ').slice(0, 19);

function conectar(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !clave) {
    throw new ErrorEntrada(
      'Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el archivo .env (copie .env.example a .env).',
    );
  }
  return createClient(url, clave, { auth: { persistSession: false } });
}

/** Llaves de un listado de cuentas, con su día. */
interface Listado {
  dia: string;
  archivo: string;
  llaves: Set<string>;
}

/** Llaves de los listados ya cargados en Supabase. */
async function listadosEnSupabase(db: SupabaseClient, existentes: CargaExistente[]): Promise<Listado[]> {
  const listados: Listado[] = [];
  for (const c of existentes.filter((x) => x.tipo === 'cuentas')) {
    const llaves = new Set<string>();
    for (let desde = 0; ; desde += 1000) {
      const r = await db.from('cuentas').select('llave').eq('carga_id', c.id).order('fila').range(desde, desde + 999);
      if (r.error) throw new Error(`No se pudo leer el listado ${c.archivo}: ${r.error.message}`);
      for (const x of r.data) if (x.llave) llaves.add(x.llave as string);
      if (r.data.length < 1000) break;
    }
    listados.push({ dia: dia(c.fecha_archivo), archivo: c.archivo, llaves });
  }
  return listados;
}

/** Agrega (o reemplaza, si es del mismo día) un listado a la lista. */
function registrarListado(listados: Listado[], nuevo: Listado): void {
  const i = listados.findIndex((l) => l.dia === nuevo.dia);
  if (i >= 0) listados[i] = nuevo;
  else listados.push(nuevo);
}

/** Deja solo las gestiones de cuentas del listado de su día de gestión. */
function filtrarGestiones(filas: Gestion[], listados: Listado[]): { filas: Gestion[]; usados: Set<string> } {
  const porDia = new Map<string, Listado | null>();
  const usados = new Set<string>();
  const quedan = filas.filter((g) => {
    if (!porDia.has(g.dia_gestion)) porDia.set(g.dia_gestion, listadoCercano(g.dia_gestion, listados, (l) => l.dia));
    const l = porDia.get(g.dia_gestion);
    if (!l) return false;
    usados.add(l.archivo);
    return l.llaves.has(g.llave);
  });
  return { filas: quedan, usados };
}

async function confirmarLimpieza(): Promise<boolean> {
  if (sinPreguntar) return true;
  if (!process.stdin.isTTY) {
    throw new ErrorEntrada('--limpiar borra todos los datos de Supabase: agregue --si para confirmarlo sin preguntar.');
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const r = await rl.question('\n⚠  Se BORRARÁN todos los datos cargados en Supabase y se cargará el cierre anterior.\n   Escriba SI para continuar: ');
  rl.close();
  return r.trim().toUpperCase() === 'SI';
}

async function cargasExistentes(db: SupabaseClient): Promise<CargaExistente[]> {
  const r = await db.from('cargas').select('id, tipo, archivo, fecha_archivo');
  if (r.error) {
    throw new Error(
      `No se pudo consultar Supabase (¿se aplicaron las migraciones con "npx supabase db push"?): ${r.error.message}`,
    );
  }
  return (r.data as CargaExistente[]).map((c) => ({ ...c, fecha_archivo: normalizar(c.fecha_archivo) }));
}

async function borrarTodo(db: SupabaseClient): Promise<number> {
  // Las filas de cuentas y gestiones se borran en cascada con su carga.
  const r = await db.from('cargas').delete({ count: 'exact' }).gt('id', 0);
  if (r.error) throw new Error(`No se pudieron borrar los datos de Supabase: ${r.error.message}`);
  return r.count ?? 0;
}

/** Sube un archivo. Antes borra las cargas que reemplaza (mismo archivo, o mismo tipo y día). */
async function subir(db: SupabaseClient, a: ArchivoEntrada, filas: object[], reemplaza: CargaExistente[]): Promise<void> {
  if (reemplaza.length) {
    const borrado = await db.from('cargas').delete().in('id', reemplaza.map((c) => c.id));
    if (borrado.error) throw new Error(`No se pudo borrar la carga anterior: ${borrado.error.message}`);
  }

  const carga = await db
    .from('cargas')
    .insert({ tipo: a.tipo, archivo: a.nombre, fecha_archivo: a.fecha, filas: 0 })
    .select('id')
    .single();
  if (carga.error) throw new Error(`No se pudo registrar ${a.nombre}: ${carga.error.message}`);
  const cargaId = carga.data.id as number;

  try {
    for (let i = 0; i < filas.length; i += LOTE) {
      const lote = filas.slice(i, i + LOTE).map((f) => ({ ...f, carga_id: cargaId }));
      const r = await db.from(a.tipo).insert(lote);
      if (r.error) throw new Error(`Error al insertar filas ${i + 1}-${i + lote.length}: ${r.error.message}`);
    }
    const fin = await db.from('cargas').update({ filas: filas.length }).eq('id', cargaId);
    if (fin.error) throw new Error(fin.error.message);
  } catch (e) {
    // Si falla a mitad, se quita la carga incompleta para no dejar datos a medias.
    await db.from('cargas').delete().eq('id', cargaId);
    throw e;
  }
}

/** Uno por tipo y día: si en INPUT hay dos del mismo tipo y día, el de hora más reciente en el nombre. */
function unoPorDia(archivos: ArchivoEntrada[]): ArchivoEntrada[] {
  const porClave = new Map<string, ArchivoEntrada>();
  for (const a of archivos) {
    const clave = `${a.tipo} ${dia(a.fecha)}`;
    const otro = porClave.get(clave);
    if (otro && otro.fecha >= a.fecha) {
      console.warn(`  Se ignora ${a.nombre}: hay otro archivo de ${a.tipo} del mismo día más reciente (${otro.nombre}).`);
      continue;
    }
    if (otro) console.warn(`  Se ignora ${otro.nombre}: hay otro archivo de ${a.tipo} del mismo día más reciente (${a.nombre}).`);
    porClave.set(clave, a);
  }
  return [...porClave.values()].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.tipo.localeCompare(b.tipo));
}

/**
 * Qué archivos subir. Con limpieza: el más antiguo de cada tipo. Incremental: los más recientes que el último
 * cargado de su tipo (si no hay nada cargado de ese tipo, solo el más reciente de INPUT).
 */
function seleccionar(candidatos: ArchivoEntrada[], existentes: CargaExistente[]): ArchivoEntrada[] {
  if (nombres.length || soloValidar) return candidatos;
  const elegidos: ArchivoEntrada[] = [];
  for (const tipo of ['cuentas', 'gestiones'] as const) {
    const etiqueta = tipo === 'cuentas' ? 'listado de cuentas' : 'gestiones';
    const delTipo = candidatos.filter((a) => a.tipo === tipo); // ordenados por fecha
    if (!delTipo.length) {
      console.warn(`  No hay archivos de ${etiqueta} en "${path.basename(carpetas[tipo])}".`);
      continue;
    }
    if (limpiar) {
      elegidos.push(delTipo[0]);
      continue;
    }
    const ultimo = existentes.filter((c) => c.tipo === tipo).sort((a, b) => a.fecha_archivo.localeCompare(b.fecha_archivo)).at(-1);
    if (!ultimo) {
      const a = delTipo.at(-1)!;
      console.warn(`  No había ${etiqueta} cargado: se toma el más reciente de "${path.basename(carpetas[tipo])}" (${a.nombre}).`);
      elegidos.push(a);
      continue;
    }
    const nuevos = delTipo.filter((a) => a.fecha > ultimo.fecha_archivo || (forzar && a.nombre === ultimo.archivo));
    if (!nuevos.length) console.log(`  ${etiqueta}: nada más reciente que lo ya cargado (${ultimo.archivo}).`);
    elegidos.push(...nuevos);
  }
  return elegidos.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.tipo.localeCompare(b.tipo));
}

async function resumenFinal(db: SupabaseClient): Promise<void> {
  const cargas = await cargasExistentes(db);
  for (const tipo of ['cuentas', 'gestiones'] as const) {
    const dias = [...new Set(cargas.filter((c) => c.tipo === tipo).map((c) => dia(c.fecha_archivo)))].sort();
    const texto = dias.length ? `${dias.length} día(s), del ${dias[0]} al ${dias.at(-1)}` : 'ninguno';
    console.log(`  En Supabase · ${tipo === 'cuentas' ? 'listados ' : 'gestiones'}: ${texto}`);
  }
}

async function main(): Promise<number> {
  console.log(limpiar ? 'CARGA CON LIMPIEZA' : soloValidar ? 'VALIDACIÓN (sin Supabase)' : 'CARGA INCREMENTAL');

  console.log(`  Carpetas de INPUT: "${path.basename(carpetas.cuentas)}" y "${path.basename(carpetas.gestiones)}"`);
  const { archivos, ignorados } = listarArchivos(limpiar ? 'cierre' : 'actual');
  if (ignorados.length) console.warn(`  Se ignoran archivos sin fecha en el nombre: ${ignorados.join(', ')}`);
  const noEncontrados = nombres.filter((n) => !archivos.some((a) => a.nombre === n));
  if (noEncontrados.length) throw new ErrorEntrada(`No se encontraron en esas carpetas: ${noEncontrados.join(', ')}`);
  const candidatos = unoPorDia(nombres.length ? archivos.filter((a) => nombres.includes(a.nombre)) : archivos);
  if (!candidatos.length) {
    console.log(limpiar ? 'No hay archivos en esas carpetas: no se borró nada.' : 'No hay archivos en esas carpetas.');
    return limpiar ? 1 : 0;
  }

  const db = soloValidar ? null : conectar();
  let existentes: CargaExistente[] = db ? await cargasExistentes(db) : [];
  const seleccion = seleccionar(candidatos, limpiar ? [] : existentes);
  if (!seleccion.length) {
    console.log(limpiar ? 'No hay archivos para cargar: no se borró nada.' : 'No hay archivos nuevos para cargar.');
    if (db) await resumenFinal(db);
    return limpiar ? 1 : 0;
  }
  // Los listados primero: las gestiones se filtran con ellos.
  seleccion.sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === 'cuentas' ? -1 : 1));
  if (limpiar) {
    // Con archivos nombrados se acepta solo el listado; sin nombres se exigen los dos, para no dejar la web a medias.
    for (const tipo of nombres.length ? (['cuentas'] as const) : (['cuentas', 'gestiones'] as const)) {
      if (!seleccion.some((a) => a.tipo === tipo)) {
        throw new ErrorEntrada(`Falta el archivo de ${tipo} en "${path.basename(carpetas[tipo])}". No se borró nada.`);
      }
    }
  }
  if (limpiar) {
    console.log('  Se cargará (el más antiguo de cada tipo):');
    for (const a of seleccion) console.log(`    · ${a.tipo.padEnd(9)} ${dia(a.fecha)}  ${a.nombre}`);
    const dias = new Set(seleccion.map((a) => dia(a.fecha)));
    if (dias.size > 1) console.warn('  ⚠ El listado y las gestiones más antiguos no son del mismo día.');
  }
  if (db) {
    if (limpiar) {
      if (!(await confirmarLimpieza())) {
        console.log('Cancelado: no se borró ni se cargó nada.');
        return 1;
      }
      const borradas = await borrarTodo(db);
      console.log(`✔ Supabase limpio (${borradas} archivo(s) cargado(s) antes).`);
      existentes = [];
    }
  }

  // Listados con los que se filtran las gestiones: los de Supabase y los que se cargan en esta corrida.
  // Al solo validar, los de INPUT.
  const listados: Listado[] = db ? await listadosEnSupabase(db, existentes) : [];
  if (!db) {
    for (const a of candidatos.filter((x) => x.tipo === 'cuentas')) {
      const { filas } = leerCuentas(a);
      registrarListado(listados, { dia: dia(a.fecha), archivo: a.nombre, llaves: new Set(filas.map((c) => c.llave).filter(Boolean)) });
    }
  }

  let errores = 0;
  let cargados = 0;
  let omitidos = 0;
  for (const a of seleccion) {
    const mismoNombre = existentes.filter((c) => c.archivo === a.nombre);
    const mismoDia = existentes.filter((c) => c.tipo === a.tipo && dia(c.fecha_archivo) === dia(a.fecha) && c.archivo !== a.nombre);
    if (!forzar && mismoNombre.length) {
      omitidos += 1;
      continue;
    }
    const masReciente = mismoDia.find((c) => c.fecha_archivo > a.fecha);
    if (!forzar && masReciente) {
      console.warn(`  Se omite ${a.nombre}: ya está cargado uno más reciente del mismo día (${masReciente.archivo}).`);
      omitidos += 1;
      continue;
    }
    try {
      const reemplaza = [...mismoNombre, ...mismoDia];
      const nota = reemplaza.length && !mismoNombre.length ? `  (reemplaza a ${mismoDia.map((c) => c.archivo).join(', ')})` : '';
      const accion = db ? '✔ Cargado' : '✔ Válido';
      if (a.tipo === 'cuentas') {
        const { filas, advertencias } = leerCuentas(a);
        for (const adv of advertencias) console.warn(`  ⚠ ${a.nombre}: ${adv}`);
        if (db) await subir(db, a, filas, reemplaza);
        registrarListado(listados, { dia: dia(a.fecha), archivo: a.nombre, llaves: new Set(filas.map((c) => c.llave).filter(Boolean)) });
        console.log(`${accion}  cuentas   ${dia(a.fecha)} ${String(filas.length).padStart(6)} cuentas    ${a.nombre}${nota}`);
      } else {
        if (!listados.length) {
          throw new ErrorEntrada('no hay ningún Listado de cuentas en PD (ni en INPUT ni en Supabase) para filtrar las gestiones; no se subió.');
        }
        const { filas: todas, advertencias } = leerGestiones(a);
        for (const adv of advertencias) console.warn(`  ⚠ ${a.nombre}: ${adv}`);
        const { filas, usados } = filtrarGestiones(todas, listados);
        if (db) await subir(db, a, filas, reemplaza);
        console.log(`${accion}  gestiones ${dia(a.fecha)} ${String(filas.length).padStart(6)} gestiones  ${a.nombre}${nota}`);
        console.log(`      de ${todas.length} en el archivo; se descartan ${todas.length - filas.length} de cuentas fuera del listado (${[...usados].join(', ')})`);
      }
      cargados += 1;
    } catch (e) {
      errores += 1;
      console.error(`✖ ${a.nombre}: ${(e as Error).message}`);
    }
  }

  if (omitidos) console.log(`  Ya cargados (se omiten; use --forzar para recargar): ${omitidos}`);
  if (db && !cargados && !errores) console.log('No hay archivos nuevos para cargar.');
  if (db) await resumenFinal(db);
  console.log(errores ? `Terminó con ${errores} archivo(s) con error.` : 'Listo.');
  return errores ? 1 : 0;
}

main()
  .then((codigo) => process.exit(codigo))
  .catch((e) => {
    console.error(e instanceof ErrorEntrada ? `Error: ${e.message}` : e);
    process.exit(2);
  });
