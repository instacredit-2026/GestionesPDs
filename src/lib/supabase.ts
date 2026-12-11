import { createClient, type PostgrestError, type SupabaseClient } from '@supabase/supabase-js';
import type { Carga, Cuenta, Gestion } from './tipos';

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

async function traerTodo<T>(tabla: 'cuentas' | 'gestiones', cargaId: number, orden: string): Promise<T[]> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await cliente()
      .from(tabla)
      .select('*')
      .eq('carga_id', cargaId)
      .order(orden)
      .range(desde, desde + PAGINA - 1);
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
  const filas = await traerTodo<Cuenta>('cuentas', cargaId, 'fila');
  return filas.map((c) => ({
    ...c,
    pagos: c.pagos === null ? null : Number(c.pagos),
    pagare: c.pagare === null ? null : Number(c.pagare),
    cuota: c.cuota === null ? null : Number(c.cuota),
    monto_disponible: c.monto_disponible === null ? null : Number(c.monto_disponible),
    estatus_promesa: c.estatus_promesa ?? '',
  }));
}

export async function traerGestiones(cargaId: number): Promise<Gestion[]> {
  const filas = await traerTodo<Gestion>('gestiones', cargaId, 'orden');
  return filas.map((g) => ({
    ...g,
    fecha_corte: sinT(g.fecha_corte)!,
    fecha_completa: sinT(g.fecha_completa),
    saldo_credito: g.saldo_credito === null ? null : Number(g.saldo_credito),
    monto_promesa: g.monto_promesa === null ? null : Number(g.monto_promesa),
    comentarios: g.comentarios ?? '',
  }));
}
