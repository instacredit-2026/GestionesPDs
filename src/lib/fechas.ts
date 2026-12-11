/**
 * Conversión de fechas (port de convertir_fecha / _valor_a_fecha de lectura.py).
 * Todo se maneja como texto "AAAA-MM-DD" o "AAAA-MM-DD hh:mm:ss", sin zona horaria, para que comparar
 * por día sea una comparación de textos y no haya corrimientos por huso horario.
 */

const MS_DIA = 86_400_000;
const ORIGEN_EXCEL = Date.UTC(1899, 11, 30);
const SERIAL_MAXIMO = 2_958_465; // 31/12/9999
const TEXTOS_VACIOS = new Set(['', '-', 'NAN', 'NAT', 'NONE', 'NULL']);

const p2 = (n: number) => String(n).padStart(2, '0');

function armar(anio: number, mes: number, dia: number, h = 0, mi = 0, s = 0): string | null {
  const d = new Date(Date.UTC(anio, mes - 1, dia, h, mi, s));
  if (d.getUTCFullYear() !== anio || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return desdeUtc(d);
}

function desdeUtc(d: Date): string {
  return (
    `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ` +
    `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`
  );
}

/** Serial de Excel (días desde 30/12/1899) → "AAAA-MM-DD hh:mm:ss"; null si está fuera de rango. */
export function serialAFecha(numero: number): string | null {
  if (!(numero > 0 && numero <= SERIAL_MAXIMO)) return null;
  return desdeUtc(new Date(ORIGEN_EXCEL + Math.round(numero * MS_DIA)));
}

/**
 * Convierte un valor suelto (Date, serial de Excel o texto) a "AAAA-MM-DD hh:mm:ss"; null si no se puede.
 * Textos aceptados: DD/MM/AAAA [hh:mm[:ss]] o ISO AAAA-MM-DD[ T]hh:mm:ss. "-" o vacío = sin fecha.
 */
export function valorAFechaHora(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : desdeUtc(valor);
  if (typeof valor === 'number') return Number.isFinite(valor) ? serialAFecha(valor) : null;
  const texto = String(valor).trim();
  if (TEXTOS_VACIOS.has(texto.toUpperCase())) return null;
  if (/^[+-]?\d+(\.\d+)?$/.test(texto)) return serialAFecha(Number(texto));

  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(texto);
  if (m) return armar(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(texto);
  if (m) return armar(+m[3], +m[2], +m[1], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  return null;
}

/** Igual que valorAFechaHora pero solo con el día: "AAAA-MM-DD". */
export function valorAFecha(valor: unknown): string | null {
  return valorAFechaHora(valor)?.slice(0, 10) ?? null;
}

/** Suma días a una fecha "AAAA-MM-DD". */
export function sumarDias(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d) + dias * MS_DIA).toISOString().slice(0, 10);
}

/** Fecha local de hoy en "AAAA-MM-DD". */
export function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

/** "AAAA-MM-DD[ hh:mm:ss]" → "DD/MM/AAAA[ hh:mm]". */
export function formatoFecha(valor: string | null | undefined, conHora = false): string {
  if (!valor) return '';
  const [a, m, d] = valor.slice(0, 10).split('-');
  const base = `${d}/${m}/${a}`;
  return conHora && valor.length > 10 ? `${base} ${valor.slice(11, 16)}` : base;
}
