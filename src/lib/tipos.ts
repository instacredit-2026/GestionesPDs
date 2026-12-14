/**
 * Tipos de los datos guardados en Supabase. Los nombres coinciden con las columnas de supabase/schema.sql.
 * Fechas: texto "AAAA-MM-DD"; fecha y hora: "AAAA-MM-DD hh:mm:ss" (sin zona horaria, como en el archivo).
 */

export type TipoCarga = 'cuentas' | 'gestiones';

export interface Carga {
  id: number;
  tipo: TipoCarga;
  archivo: string;
  fecha_archivo: string;
  filas: number;
  cargado_en: string;
}

/** Una fila del listado de cuentas en PD (INPUT A). */
export interface Cuenta {
  fila: number;
  fecha_listado: string;
  llave: string;
  cosecha: string | null;
  canal: string | null;
  modalidad_resumen: string | null;
  nombre_mod: string | null;
  clasificacion_credito: string | null;
  pagare: number | null;
  cuota: number | null;
  rango_edades: string | null;
  asesor: string | null;
  correo: string | null;
  celular: string | null;
  pd: string | null;
  forma_pago: string | null;
  primera_cuota: string | null;
  lugar_trabajo: string | null;
  capacidad_descuento: string | null;
  monto_disponible: number | null;
  identificacion: string | null;
  comentario: string | null;
  pagos: number | null;
  fecha_promesa: string | null;
  estatus_promesa: string;
}

/** Una fila del archivo de gestiones (INPUT B). */
export interface Gestion {
  orden: number;
  fecha_corte: string;
  indice: string | null;
  credito: string | null;
  llave: string;
  nit_cliente: string | null;
  nombre_cliente: string | null;
  saldo_credito: number | null;
  codigo_accion: string | null;
  codigo_resultado: string | null;
  usuario_registro: string | null;
  fecha_actividad: string | null;
  fecha_promesa: string | null;
  monto_promesa: number | null;
  supervisor_gestion: string | null;
  fecha_completa: string | null;
  comentarios: string;
  razon_mora: string | null;
  causa_no_pago: string | null;
  estatus_promesa: string | null;
  se_envio_correo_explicito: string | null;
  /** Día de la gestión (filtro del sitio): Fecha Actividad, o la fecha del archivo si viene vacía. */
  dia_gestion: string;
  /** Carga (archivo) de la que viene; solo en los datos leídos de Supabase. */
  carga_id?: number;
}

/** Un día con gestiones cargadas (vista dias_gestion). */
export interface DiaGestion {
  dia: string;
  gestiones: number;
}

/** Parámetros del resumen (equivalen a las celdas PARAM_* del Excel y a config.toml). */
export interface Parametros {
  /** Se cuentan las cuentas con primera_cuota <= esta fecha (AAAA-MM-DD). */
  fechaLimiteCorte: string;
  /** Primer día del rango de promesas (AAAA-MM-DD). */
  fechaPromesa: string;
  /** Días del rango de promesas, contando fechaPromesa (2 = hoy y mañana). */
  diasPromesa: number;
  /** Una cuenta cumple si Pagos >= umbral (1.0 = 100 %). */
  umbralPagos: number;
  /** Expresión regular (sin distinguir mayúsculas) que identifica un correo en Comentarios. */
  patronCorreo: string;
}
