/**
 * Sube a Supabase los archivos de la carpeta INPUT.
 *
 * En Supabase hay UN solo archivo de cada tipo: un "Listado de cuentas en PD" y un "GestionMacroConsolidado".
 * Se toma el más reciente de cada tipo (por la fecha del nombre) y, al subirlo, reemplaza al anterior de ese tipo.
 *
 *   npm run cargar                 sube el más reciente de cada tipo si todavía no es el que está en Supabase
 *   npm run cargar -- --forzar     lo vuelve a subir aunque ya esté cargado
 *   npm run cargar -- --validar    solo lee y valida los archivos, sin conectarse a Supabase
 *   npm run cargar -- "Listado de cuentas en PD 2026-12-09.xlsx"   usa ese archivo en vez del más reciente de su tipo
 *
 * Usa SUPABASE_SERVICE_ROLE_KEY del archivo .env (nunca se envía al navegador).
 */

import 'dotenv/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ErrorEntrada } from '../src/lib/lectura';
import { leerCuentas, leerGestiones, listarArchivos, type ArchivoEntrada } from './archivos';

const LOTE = 500;

const args = process.argv.slice(2);
const forzar = args.includes('--forzar');
const soloValidar = args.includes('--validar');
const nombres = args.filter((a) => !a.startsWith('--'));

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

function leer(a: ArchivoEntrada) {
  return a.tipo === 'cuentas' ? leerCuentas(a) : leerGestiones(a);
}

async function subir(db: SupabaseClient, a: ArchivoEntrada, filas: object[]): Promise<void> {
  // Solo hay una carga por tipo: se borra la anterior de este tipo (sus filas se borran en cascada).
  const borrado = await db.from('cargas').delete().eq('tipo', a.tipo);
  if (borrado.error) throw new Error(`No se pudo borrar la carga anterior de ${a.tipo}: ${borrado.error.message}`);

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

async function main(): Promise<number> {
  const { archivos, ignorados } = listarArchivos();
  if (ignorados.length) console.warn(`Se ignoran archivos sin fecha en el nombre: ${ignorados.join(', ')}`);
  const noEncontrados = nombres.filter((n) => !archivos.some((a) => a.nombre === n));
  if (noEncontrados.length) throw new ErrorEntrada(`No se encontraron en INPUT: ${noEncontrados.join(', ')}`);
  const candidatos = nombres.length ? archivos.filter((a) => nombres.includes(a.nombre)) : archivos;

  // Uno por tipo: el de fecha más reciente (listarArchivos ya los ordena por tipo y fecha).
  let seleccion: ArchivoEntrada[] = [];
  for (const tipo of ['cuentas', 'gestiones'] as const) {
    const delTipo = candidatos.filter((a) => a.tipo === tipo);
    if (!delTipo.length) continue;
    seleccion.push(delTipo[delTipo.length - 1]);
    const otros = delTipo.slice(0, -1).map((a) => a.nombre);
    if (otros.length) console.warn(`Solo se carga un archivo de ${tipo}; se ignoran los más antiguos: ${otros.join(', ')}`);
  }

  const db = soloValidar ? null : conectar();
  if (db && !forzar) {
    const r = await db.from('cargas').select('archivo');
    if (r.error) throw new Error(`No se pudo consultar Supabase (¿se aplicaron las migraciones con "npx supabase db push"?): ${r.error.message}`);
    const ya = new Set(r.data.map((x) => x.archivo as string));
    const omitidos = seleccion.filter((a) => ya.has(a.nombre));
    if (omitidos.length) console.log(`Ya cargados (se omiten; use --forzar para recargar): ${omitidos.length}`);
    seleccion = seleccion.filter((a) => !ya.has(a.nombre));
  }
  if (!seleccion.length) {
    console.log('No hay archivos nuevos para cargar.');
    return 0;
  }

  let errores = 0;
  for (const a of seleccion) {
    try {
      const { filas, advertencias } = leer(a);
      for (const adv of advertencias) console.warn(`  ⚠ ${a.nombre}: ${adv}`);
      if (db) await subir(db, a, filas);
      console.log(`${db ? '✔ Cargado' : '✔ Válido'}  ${a.tipo.padEnd(9)} ${String(filas.length).padStart(5)} filas  ${a.nombre}`);
    } catch (e) {
      errores += 1;
      console.error(`✖ ${a.nombre}: ${(e as Error).message}`);
    }
  }
  console.log(errores ? `Terminó con ${errores} archivo(s) con error.` : 'Listo.');
  return errores ? 1 : 0;
}

main()
  .then((codigo) => process.exit(codigo))
  .catch((e) => {
    console.error(e instanceof ErrorEntrada ? `Error: ${e.message}` : e);
    process.exit(2);
  });
