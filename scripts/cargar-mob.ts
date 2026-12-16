/**
 * Carga los MOB de una cosecha en Supabase (tablas mob_cargas, mob_cuentas, mob_gestiones).
 *
 * Archivos en las mismas carpetas de INPUT, con el nombre empezando por "MOB<n>":
 *   INPUT/Listado de cuentas en PD/MOB2 Listados de cuentas 2026-10-31.xlsx
 *   INPUT/GestionesMacroConsolidado/MOB2 GestionMacroConsolidado_10122026123021.txt
 *
 * Cada vez que se ejecuta BORRA todo lo MOB de Supabase y carga lo que hay en INPUT (no toca los datos de PD).
 * Por cada etiqueta (MOB2, MOB3, …) toma el listado y el archivo de gestiones de fecha más reciente en el nombre.
 * Del archivo de gestiones solo se suben las de créditos del listado MOB de la misma etiqueta
 * (Llave del listado = columna "llave", antes "credito"; en gestiones, Credito sin "_").
 * Primero lee y filtra todo; solo si no hay errores borra lo anterior y sube lo nuevo.
 *
 *   npm run cargar:mob                 borra lo MOB y carga lo de INPUT
 *   npm run cargar:mob -- --validar    solo lee y filtra, sin conectarse a Supabase
 *
 * Usa SUPABASE_SERVICE_ROLE_KEY del archivo .env (nunca se envía al navegador).
 */

import 'dotenv/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ErrorEntrada } from '../src/lib/lectura';
import type { CuentaMob } from '../src/lib/mob';
import type { Gestion } from '../src/lib/tipos';
import { leerCuentasMob, leerGestiones, listarArchivos, type ArchivoEntrada } from './archivos';

const LOTE = 500;
const soloValidar = process.argv.slice(2).includes('--validar');
let yaBorrado = false;

interface Paquete {
  mob: string;
  listado: ArchivoEntrada;
  cuentas: CuentaMob[];
  gestiones: ArchivoEntrada | null;
  filasGestiones: Gestion[];
  totalGestiones: number;
}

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

/** Lee y filtra los archivos de cada etiqueta MOB. No toca Supabase. */
function preparar(): Paquete[] {
  const { archivos, ignorados } = listarArchivos(true);
  if (ignorados.length) console.warn(`  Se ignoran archivos MOB sin fecha en el nombre: ${ignorados.join(', ')}`);
  const etiquetas = [...new Set(archivos.map((a) => a.mob!))].sort();
  if (!etiquetas.length) throw new ErrorEntrada('No hay archivos MOB en INPUT (el nombre debe empezar con "MOB2 ", "MOB3 ", …).');

  const paquetes: Paquete[] = [];
  for (const mob of etiquetas) {
    const delMob = archivos.filter((a) => a.mob === mob); // ordenados por tipo y fecha
    const listados = delMob.filter((a) => a.tipo === 'cuentas');
    const archivosG = delMob.filter((a) => a.tipo === 'gestiones');
    const listado = listados.at(-1);
    if (!listado) throw new ErrorEntrada(`${mob}: no hay listado de cuentas MOB en INPUT; sin listado no se pueden filtrar las gestiones.`);
    if (listados.length > 1) console.warn(`  ${mob}: se usa el listado más reciente (${listado.nombre}); se ignoran ${listados.length - 1}.`);
    const gestiones = archivosG.at(-1) ?? null;
    if (archivosG.length > 1) console.warn(`  ${mob}: se usa el archivo de gestiones más reciente (${gestiones!.nombre}); se ignoran ${archivosG.length - 1}.`);
    if (!gestiones) console.warn(`  ${mob}: no hay archivo de gestiones MOB; se carga solo el listado.`);

    const { filas: cuentas, advertencias } = leerCuentasMob(listado);
    for (const adv of advertencias) console.warn(`  ⚠ ${listado.nombre}: ${adv}`);
    const llaves = new Set(cuentas.map((c) => c.llave).filter(Boolean));
    const g = gestiones ? leerGestiones(gestiones, (llave) => llaves.has(llave)) : { filas: [], total: 0, advertencias: [] };
    for (const adv of g.advertencias) console.warn(`  ⚠ ${gestiones!.nombre}: ${adv}`);
    paquetes.push({ mob, listado, cuentas, gestiones, filasGestiones: g.filas, totalGestiones: g.total });
  }
  return paquetes;
}

async function insertar(db: SupabaseClient, tabla: string, filas: object[], cargaId: number): Promise<void> {
  for (let i = 0; i < filas.length; i += LOTE) {
    const lote = filas.slice(i, i + LOTE).map((f) => ({ ...f, carga_id: cargaId }));
    const r = await db.from(tabla).insert(lote);
    if (r.error) throw new Error(`Error al insertar filas ${i + 1}-${i + lote.length} en ${tabla}: ${r.error.message}`);
  }
}

async function subir(db: SupabaseClient, mob: string, a: ArchivoEntrada, filas: object[], filasArchivo: number): Promise<void> {
  const carga = await db
    .from('mob_cargas')
    .insert({ tipo: a.tipo, mob, archivo: a.nombre, fecha_archivo: a.fecha, filas: filas.length, filas_archivo: filasArchivo })
    .select('id')
    .single();
  if (carga.error) {
    throw new Error(
      `No se pudo registrar ${a.nombre} (¿se aplicó la migración de MOB con "npx supabase db push"?): ${carga.error.message}`,
    );
  }
  await insertar(db, a.tipo === 'cuentas' ? 'mob_cuentas' : 'mob_gestiones', filas, carga.data.id as number);
}

async function main(): Promise<number> {
  console.log(soloValidar ? 'MOB · VALIDACIÓN (sin Supabase)' : 'MOB · BORRAR Y CARGAR');
  const paquetes = preparar();

  for (const p of paquetes) {
    const conGestion = new Set(p.filasGestiones.map((g) => g.llave)).size;
    console.log(`  ${p.mob} · listado ${p.listado.nombre}: ${p.cuentas.length} créditos`);
    if (p.gestiones) {
      console.log(
        `  ${p.mob} · gestiones ${p.gestiones.nombre}: ${p.filasGestiones.length} de ${p.totalGestiones} ` +
          `(${conGestion} de ${p.cuentas.length} créditos con gestión; se descartan ${p.totalGestiones - p.filasGestiones.length})`,
      );
    }
  }
  if (soloValidar) {
    console.log('Listo (no se cambió nada en Supabase).');
    return 0;
  }

  const db = conectar();
  const borrado = await db.from('mob_cargas').delete({ count: 'exact' }).gt('id', 0);
  if (borrado.error) {
    throw new Error(`No se pudo borrar lo MOB anterior (¿se aplicó la migración de MOB?): ${borrado.error.message}`);
  }
  yaBorrado = true;
  console.log(`✔ MOB anterior borrado (${borrado.count ?? 0} archivo(s)).`);

  for (const p of paquetes) {
    await subir(db, p.mob, p.listado, p.cuentas, p.cuentas.length);
    console.log(`✔ Cargado  ${p.mob} listado    ${String(p.cuentas.length).padStart(6)} créditos   ${p.listado.nombre}`);
    if (p.gestiones) {
      await subir(db, p.mob, p.gestiones, p.filasGestiones, p.totalGestiones);
      console.log(`✔ Cargado  ${p.mob} gestiones  ${String(p.filasGestiones.length).padStart(6)} gestiones  ${p.gestiones.nombre}`);
    }
  }
  console.log('Listo.');
  return 0;
}

main()
  .then((codigo) => process.exit(codigo))
  .catch((e) => {
    console.error(e instanceof ErrorEntrada ? `Error: ${e.message}` : e);
    if (yaBorrado) console.error('Lo MOB anterior ya se había borrado: corrija el problema y vuelva a ejecutar la carga MOB.');
    process.exit(2);
  });
