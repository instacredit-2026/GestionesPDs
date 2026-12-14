/**
 * Lectura, validación y normalización de los archivos de entrada (port de resumen_cuentas/lectura.py).
 * No usa Node ni el navegador: recibe el texto ya decodificado (gestiones) o las filas ya leídas del
 * Excel (cuentas). La decodificación (NUL, UTF-8/cp850) y la lectura del .xlsx están en scripts/archivos.ts.
 */

import { valorAFecha, valorAFechaHora } from './fechas';
import type { Cuenta, Gestion } from './tipos';

export class ErrorEntrada extends Error {}

export const COLUMNAS_CUENTAS = [
  'Cosecha', 'Llave', 'Canal', 'Modalidad Resumen', 'nombre_mod', 'Clasificación Credito', '$ Pagaré',
  '$ Cuota', 'Rango Edades', 'Asesor', 'Correo', 'Celular', 'PD', 'Forma de pago', 'primera_cuota',
  'Lugar de trabajo', 'Capacidad Descuento', 'Monto Disponible', 'Identificacion', 'Comentario', 'Pagos',
  'Fecha Promesa', 'Estatus Promesa',
] as const;

export const COLUMNAS_GESTIONES = [
  'INDICE', 'Llave', 'Credito', 'Nit del cliente', 'Nombre Cliente', 'Saldo del crédito', 'Codigo Accion',
  'Codigo Resultado', 'Usuario Registro', 'Fecha Actividad', 'Fecha Promesa', 'Monto Promesa',
  'Supervisor_Gestion', 'Fecha Completa', 'Comentarios', 'Razon Mora', 'Causa no pago', 'Estatus Promesa',
] as const;

export const COLUMNA_CORREO_EXPLICITA = '¿Se envió correo?';
/** Valor de relleno que trae "Fecha Promesa" cuando no hay promesa: se guarda vacío. */
export const FECHA_PROMESA_RELLENO = '1990-01-01';

// ───────────────────────────── utilidades ─────────────────────────────

export function validarColumnas(columnas: string[], requeridas: readonly string[], input: string, archivo: string): void {
  const faltantes = requeridas.filter((c) => !columnas.includes(c));
  if (faltantes.length) {
    throw new ErrorEntrada(
      `${input} (${archivo}) no tiene las columnas requeridas: ${JSON.stringify(faltantes)}.\n` +
        `Columnas encontradas: ${JSON.stringify(columnas)}`,
    );
  }
}

/** Llave como texto sin espacios y en mayúsculas ('' si es nula). */
export function normalizarLlave(valor: unknown): string {
  return valor === null || valor === undefined ? '' : String(valor).trim().toUpperCase();
}

/** Renombra la segunda columna "Fecha Actividad" (la que trae fecha y hora) a "Fecha Completa". */
export function renombrarFechaCompleta(columnas: string[]): string[] {
  let vistas = 0;
  return columnas.map((col) => {
    const nombre = String(col ?? '').trim();
    if (nombre === 'Fecha Actividad') {
      vistas += 1;
      if (vistas === 2) return 'Fecha Completa';
    }
    return nombre;
  });
}

function texto(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  const t = String(valor);
  return t === '' ? null : t;
}

function numero(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  const t = String(valor).trim();
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Separadores de línea que usa Python str.splitlines(), para partir el archivo igual que el proyecto original. */
const SALTOS_DE_LINEA = /\r\n|[\n\r\v\f\x1c\x1d\x1e\x85\u2028\u2029]/u;

// ───────────────────────────── gestiones (INPUT B) ─────────────────────────────

export interface Advertencias {
  advertencias: string[];
}

/**
 * Convierte el texto de un archivo de gestiones (separado por "~", sin comillas) en filas.
 * Si el archivo no trae "Llave", se arma desde "Credito" quitando el "_" (AVP_17359 → AVP17359).
 * "incluir" (opcional) descarta las gestiones cuya Llave no interesa antes de armarlas: para archivos muy
 * grandes (MOB) que se filtran por un listado. "orden" sigue siendo la posición en el archivo.
 */
export function parsearGestiones(
  contenido: string,
  archivo: string,
  fechaCorte: string,
  separador = '~',
  incluir?: (llave: string) => boolean,
): { filas: Gestion[]; total: number } & Advertencias {
  const lineas = contenido.split(SALTOS_DE_LINEA).filter((l) => l.trim() !== '');
  if (!lineas.length) throw new ErrorEntrada(`El archivo ${archivo} está vacío.`);

  const encabezado = renombrarFechaCompleta(lineas[0].split(separador));
  const columnas = encabezado.includes('Llave') || !encabezado.includes('Credito') ? encabezado : [...encabezado, 'Llave'];
  validarColumnas(columnas, COLUMNAS_GESTIONES, 'INPUT B (gestiones)', archivo);
  const pos = (c: string) => encabezado.indexOf(c);
  const iLlave = pos('Llave');
  const iCorreo = pos(COLUMNA_CORREO_EXPLICITA);

  const diaArchivo = fechaCorte.slice(0, 10);
  const iCredito = pos('Credito');
  const llaveDe = (campos: string[]) =>
    normalizarLlave(iLlave >= 0 ? campos[iLlave] : (campos[iCredito] ?? '').replaceAll('_', ''));
  const filas: Gestion[] = [];
  for (let i = 0; i < lineas.length - 1; i += 1) {
    const linea = lineas[i + 1];
    const campos = linea.split(separador);
    if (incluir && !incluir(llaveDe(campos))) continue;
    if (campos.length > encabezado.length) {
      throw new ErrorEntrada(
        `${archivo} tiene filas con un número de columnas distinto al encabezado: línea ${i + 2} ` +
          `(${campos.length} campos, se esperaban ${encabezado.length}).`,
      );
    }
    const v = (c: string): string | null => {
      const k = pos(c);
      return k < 0 ? null : campos[k] ?? null; // filas cortas: los campos que faltan quedan vacíos
    };
    const credito = v('Credito');
    const fechaActividad = valorAFecha(v('Fecha Actividad'));
    filas.push({
      orden: i,
      fecha_corte: fechaCorte,
      indice: texto(v('INDICE')),
      credito: texto(credito),
      llave: llaveDe(campos),
      nit_cliente: texto(v('Nit del cliente')),
      nombre_cliente: texto(v('Nombre Cliente')),
      saldo_credito: numero(v('Saldo del crédito')),
      codigo_accion: texto(v('Codigo Accion')),
      codigo_resultado: texto(v('Codigo Resultado')),
      usuario_registro: texto(v('Usuario Registro')),
      fecha_actividad: fechaActividad,
      fecha_promesa: valorAFecha(v('Fecha Promesa')),
      monto_promesa: numero(v('Monto Promesa')),
      supervisor_gestion: texto(v('Supervisor_Gestion')),
      fecha_completa: valorAFechaHora(v('Fecha Completa')),
      comentarios: v('Comentarios') ?? '',
      razon_mora: texto(v('Razon Mora')),
      causa_no_pago: texto(v('Causa no pago')),
      estatus_promesa: texto(v('Estatus Promesa')),
      se_envio_correo_explicito: iCorreo >= 0 ? campos[iCorreo] ?? '' : null,
      dia_gestion: fechaActividad ?? diaArchivo,
    });
  }

  const advertencias: string[] = [];
  const sinLlave = filas.filter((g) => g.llave === '').length;
  if (sinLlave) advertencias.push(`${sinLlave} gestión(es) sin Llave.`);
  return { filas, total: lineas.length - 1, advertencias };
}

// ───────────────────────────── cuentas (INPUT A) ─────────────────────────────

/**
 * Convierte las filas de la primera hoja del Excel de cuentas (primera fila = encabezado) en cuentas.
 * Valida las 23 columnas, normaliza Llave, convierte fechas (fecha real, serial de Excel, DD/MM/AAAA, ISO;
 * "-" o vacío = sin fecha), quita el relleno 1990-01-01 de Fecha Promesa y convierte Pagos a número.
 */
export function parsearCuentas(
  tabla: unknown[][],
  archivo: string,
  fechaListado: string,
): { filas: Cuenta[] } & Advertencias {
  if (!tabla.length) throw new ErrorEntrada(`El archivo ${archivo} está vacío.`);
  const encabezado = renombrarFechaCompleta(tabla[0].map((c) => String(c ?? '')));
  validarColumnas(encabezado, COLUMNAS_CUENTAS, 'INPUT A (cuentas)', archivo);
  const pos = Object.fromEntries(COLUMNAS_CUENTAS.map((c) => [c, encabezado.indexOf(c)])) as Record<
    (typeof COLUMNAS_CUENTAS)[number],
    number
  >;

  const advertencias: string[] = [];
  let pagosInvalidos = 0;
  let promesasRelleno = 0;

  const datos = tabla.slice(1).filter((fila) => fila.some((x) => x !== null && x !== undefined && x !== ''));
  const filas: Cuenta[] = datos.map((fila, i) => {
    const v = (c: (typeof COLUMNAS_CUENTAS)[number]) => fila[pos[c]] ?? null;
    const t = (c: (typeof COLUMNAS_CUENTAS)[number]) => {
      const x = v(c);
      return x === null ? null : texto(typeof x === 'number' && Number.isInteger(x) ? String(x) : x);
    };
    const pagos = numero(v('Pagos'));
    if (pagos === null && v('Pagos') !== null && v('Pagos') !== '') pagosInvalidos += 1;
    let fechaPromesa = valorAFecha(v('Fecha Promesa'));
    if (fechaPromesa === FECHA_PROMESA_RELLENO) {
      fechaPromesa = null;
      promesasRelleno += 1;
    }
    return {
      fila: i,
      fecha_listado: fechaListado,
      llave: normalizarLlave(v('Llave')),
      cosecha: valorAFecha(v('Cosecha')),
      canal: t('Canal'),
      modalidad_resumen: t('Modalidad Resumen'),
      nombre_mod: t('nombre_mod'),
      clasificacion_credito: t('Clasificación Credito'),
      pagare: numero(v('$ Pagaré')),
      cuota: numero(v('$ Cuota')),
      rango_edades: t('Rango Edades'),
      asesor: t('Asesor'),
      correo: t('Correo'),
      celular: t('Celular'),
      pd: t('PD'),
      forma_pago: t('Forma de pago'),
      primera_cuota: valorAFecha(v('primera_cuota')),
      lugar_trabajo: t('Lugar de trabajo'),
      capacidad_descuento: t('Capacidad Descuento'),
      monto_disponible: numero(v('Monto Disponible')),
      identificacion: t('Identificacion'),
      comentario: t('Comentario'),
      pagos,
      fecha_promesa: fechaPromesa,
      estatus_promesa: String(v('Estatus Promesa') ?? '').trim(),
    };
  });

  const vacias = filas.filter((c) => c.llave === '').length;
  if (vacias) advertencias.push(`${vacias} fila(s) sin Llave; no se cuentan en el resumen.`);
  const vistas = new Map<string, number>();
  for (const c of filas) if (c.llave) vistas.set(c.llave, (vistas.get(c.llave) ?? 0) + 1);
  const duplicadas = [...vistas].filter(([, n]) => n > 1).map(([k]) => k);
  if (duplicadas.length) advertencias.push(`${duplicadas.length} Llave(s) duplicada(s): ${duplicadas.slice(0, 20).join(', ')}`);
  const sinCorte = filas.filter((c) => c.primera_cuota === null).length;
  if (sinCorte) advertencias.push(`${sinCorte} cuenta(s) sin primera_cuota válida.`);
  if (pagosInvalidos) advertencias.push(`${pagosInvalidos} valor(es) de Pagos no numéricos se tratan como vacíos.`);
  if (promesasRelleno) advertencias.push(`${promesasRelleno} Fecha Promesa con relleno ${FECHA_PROMESA_RELLENO} → vacía.`);
  return { filas, advertencias };
}
