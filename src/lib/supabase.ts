import { createClient, type PostgrestError, type SupabaseClient } from '@supabase/supabase-js';
import type { ResumenBienvenida } from './bienvenida';
import type { CargaMob, CuentaMob } from './mob';
import type { Carga, Cuenta, DiaGestion, Gestion } from './tipos';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Cliente único de Supabase (solo navegador, clave pública "anon"). null si faltan las variables de entorno.
 * La sesión del usuario se guarda en localStorage y se renueva sola; las consultas viajan con su token,
 * así que RLS solo deja leer a usuarios autenticados.
 */
export const supabase: SupabaseClient | null =
  URL && ANON
    ? createClient(URL, ANON, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })
    : null;

/** La lectura falló porque no hay sesión válida (sin login, token vencido o revocado). */
export class ErrorSesion extends Error {
  constructor() {
    super('Tu sesión no es válida o expiró. Inicia sesión de nuevo.');
    this.name = 'ErrorSesion';
  }
}

/**
 * 42501: permiso denegado (rol anon, sin sesión). PGRST301/302/303: token ausente, inválido o vencido.
 * Cualquier otro error se informa con el mensaje de Supabase.
 */
function fallo(que: string, e: PostgrestError): Error {
  if (['42501', 'PGRST301', 'PGRST302', 'PGRST303'].includes(e.code) || /jwt/i.test(e.message)) return new ErrorSesion();
  return new Error(`No se pudo leer ${que}: ${e.message}`);
}

const PAGINA = 1000; // Supabase devuelve como máximo 1000 filas por consulta

/** Postgres devuelve "2026-12-07T08:27:04"; el resto del código usa "2026-12-07 08:27:04". */
const sinT = (v: string | null) => (v ? v.replace('T', ' ').slice(0, 19) : v);

function cliente(): SupabaseClient {
  if (!supabase) throw new Error('Falta configurar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env');
  return supabase;
}

/** Trae todas las filas que cumplen el filtro, de a PAGINA. "orden" debe identificar cada fila (paginado estable). */
async function traerTodo<T>(tabla: 'cuentas' | 'gestiones' | 'mob_cuentas' | 'mob_gestiones', filtro: Record<string, string | number>, orden: string[]): Promise<T[]> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += PAGINA) {
    let q = cliente().from(tabla).select('*');
    for (const [col, valor] of Object.entries(filtro)) q = q.eq(col, valor);
    for (const col of orden) q = q.order(col);
    const { data, error } = await q.range(desde, desde + PAGINA - 1);
    if (error) throw fallo(tabla, error);
    filas.push(...(data as T[]));
    if (data.length < PAGINA) return filas;
  }
}

export async function traerCargas(): Promise<Carga[]> {
  const { data, error } = await cliente().from('cargas').select('*').order('fecha_archivo', { ascending: false });
  if (error) throw fallo('la lista de archivos cargados', error);
  return (data as Carga[]).map((c) => ({ ...c, fecha_archivo: sinT(c.fecha_archivo)! }));
}

export async function traerCuentas(cargaId: number): Promise<Cuenta[]> {
  const filas = await traerTodo<Cuenta>('cuentas', { carga_id: cargaId }, ['fila']);
  return filas.map((c) => ({
    ...c,
    pagos: c.pagos === null ? null : Number(c.pagos),
    pagare: c.pagare === null ? null : Number(c.pagare),
    cuota: c.cuota === null ? null : Number(c.cuota),
    monto_disponible: c.monto_disponible === null ? null : Number(c.monto_disponible),
    estatus_promesa: c.estatus_promesa ?? '',
  }));
}

/** Días con gestiones cargadas, del más reciente al más antiguo. */
export async function traerDias(): Promise<DiaGestion[]> {
  const { data, error } = await cliente().from('dias_gestion').select('dia, gestiones').order('dia', { ascending: false });
  if (error) throw fallo('los días con gestiones', error);
  return data as DiaGestion[];
}

const ORDEN_GESTIONES = ['fecha_corte', 'carga_id', 'orden'];

/** Gestiones de un día (dia_gestion = Fecha Actividad), en el orden de los archivos. */
export async function traerGestionesDelDia(dia: string): Promise<Gestion[]> {
  return normalizarGestiones(await traerTodo<Gestion>('gestiones', { dia_gestion: dia }, ORDEN_GESTIONES));
}

/** Todas las gestiones cargadas de una Llave (todos los días): su historial. */
export async function traerGestionesDeLlave(llave: string): Promise<Gestion[]> {
  return normalizarGestiones(await traerTodo<Gestion>('gestiones', { llave }, ORDEN_GESTIONES));
}

function normalizarGestiones(filas: Gestion[]): Gestion[] {
  return filas.map((g) => ({
    ...g,
    fecha_corte: sinT(g.fecha_corte)!,
    fecha_completa: sinT(g.fecha_completa),
    saldo_credito: g.saldo_credito === null ? null : Number(g.saldo_credito),
    monto_promesa: g.monto_promesa === null ? null : Number(g.monto_promesa),
    comentarios: g.comentarios ?? '',
  }));
}

// ───────────── MOB de una cosecha ─────────────

const numeroONull = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export async function traerCargasMob(): Promise<CargaMob[]> {
  const { data, error } = await cliente().from('mob_cargas').select('*').order('fecha_archivo', { ascending: false });
  if (error) throw fallo('la lista de archivos MOB', error);
  return (data as CargaMob[]).map((c) => ({ ...c, fecha_archivo: sinT(c.fecha_archivo)! }));
}

export async function traerCuentasMob(cargaId: number): Promise<CuentaMob[]> {
  const filas = await traerTodo<CuentaMob>('mob_cuentas', { carga_id: cargaId }, ['fila']);
  return filas.map((c) => ({
    ...c,
    fecha_aprobado: sinT(c.fecha_aprobado),
    fecha_formalizado: sinT(c.fecha_formalizado),
    monto_pagare: numeroONull(c.monto_pagare),
    mob: numeroONull(c.mob),
    dia: numeroONull(c.dia),
    monto_colocado: numeroONull(c.monto_colocado),
    score: numeroONull(c.score),
    pagos: numeroONull(c.pagos),
    cuota: numeroONull(c.cuota),
    pago: numeroONull(c.pago),
    diff: numeroONull(c.diff),
  }));
}

/** Gestiones MOB de una carga (ya vienen filtradas a los créditos del listado). */
export async function traerGestionesMob(cargaId: number): Promise<Gestion[]> {
  return normalizarGestiones(await traerTodo<Gestion>('mob_gestiones', { carga_id: cargaId }, ORDEN_GESTIONES));
}

/** Historial MOB de una Llave. */
export async function traerGestionesMobDeLlave(llave: string): Promise<Gestion[]> {
  return normalizarGestiones(await traerTodo<Gestion>('mob_gestiones', { llave }, ORDEN_GESTIONES));
}

// ───────────── Llamada de bienvenida ─────────────

/** Resumen de la llamada de bienvenida tal como lo calculó el script local (solo cifras agrupadas). */
export interface CargaBienvenida {
  archivo_bitacora: string;
  archivo_llamadas: string;
  cargado_en: string;
  datos: ResumenBienvenida;
}

/** El resumen más reciente; null si todavía no se cargó ninguno. */
export async function traerBienvenida(): Promise<CargaBienvenida | null> {
  const { data, error } = await cliente()
    .from('bienvenida_resumen')
    .select('archivo_bitacora, archivo_llamadas, cargado_en, datos')
    .order('cargado_en', { ascending: false })
    .limit(1);
  if (error) throw fallo('el resumen de la llamada de bienvenida', error);
  return (data?.[0] as CargaBienvenida | undefined) ?? null;
}
