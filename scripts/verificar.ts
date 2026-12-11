/**
 * Calcula el resumen con los archivos locales de INPUT (sin Supabase) e imprime los valores de cada fila,
 * para compararlos con el Excel o el log del proyecto Python.
 *
 *   npm run verificar -- --cuentas "Listado de cuentas en PD 2026-11-26.xlsx" \
 *       --gestiones GestionMacroConsolidado_26112026110607.txt --fecha-promesa 2026-11-26 [--json]
 *
 * Otros parámetros: --fecha-limite-corte AAAA-MM-DD, --dias-promesa N, --umbral-pagos X, --patron-correo RE.
 * Sin --cuentas / --gestiones se usan los más recientes de INPUT.
 */

import { PARAMETROS_DEFECTO, calcularColumnas } from '../src/lib/calculos';
import { hoy } from '../src/lib/fechas';
import { construirSecciones, valoresPorId } from '../src/lib/resumen';
import type { Parametros } from '../src/lib/tipos';
import { leerCuentas, leerGestiones, listarArchivos } from './archivos';

const args = process.argv.slice(2);
const opcion = (nombre: string) => {
  const i = args.indexOf(`--${nombre}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const { archivos } = listarArchivos();
const elegir = (tipo: 'cuentas' | 'gestiones', nombre?: string) => {
  const candidatos = archivos.filter((a) => a.tipo === tipo);
  const a = nombre ? candidatos.find((x) => x.nombre === nombre) : candidatos.at(-1);
  if (!a) throw new Error(`No se encontró el archivo de ${tipo}${nombre ? `: ${nombre}` : ''}`);
  return a;
};

const aCuentas = elegir('cuentas', opcion('cuentas'));
const aGestiones = elegir('gestiones', opcion('gestiones'));
const p: Parametros = {
  fechaLimiteCorte: opcion('fecha-limite-corte') ?? PARAMETROS_DEFECTO.fechaLimiteCorte,
  fechaPromesa: opcion('fecha-promesa') ?? hoy(),
  diasPromesa: Number(opcion('dias-promesa') ?? PARAMETROS_DEFECTO.diasPromesa),
  umbralPagos: Number(opcion('umbral-pagos') ?? PARAMETROS_DEFECTO.umbralPagos),
  patronCorreo: opcion('patron-correo') ?? PARAMETROS_DEFECTO.patronCorreo,
};

const cuentas = leerCuentas(aCuentas);
const gestiones = leerGestiones(aGestiones);
const r = calcularColumnas(cuentas.filas, gestiones.filas, p);
const secciones = construirSecciones(r.cuentas, p);
const valores = valoresPorId(secciones);

if (args.includes('--json')) {
  console.log(JSON.stringify(valores));
} else {
  console.log(`Cuentas:   ${aCuentas.nombre} (${cuentas.filas.length} filas)`);
  console.log(`Gestiones: ${aGestiones.nombre} (${gestiones.filas.length} filas, ${r.gestionesIgnoradas} fuera del listado)`);
  console.log(`Parámetros: ${JSON.stringify(p)}\n`);
  for (const s of secciones) {
    console.log(s.titulo);
    for (const f of s.filas) {
      const extra = f.extraId ? `   [${f.extraId} = ${f.extraValor}]` : '';
      console.log(`  ${f.id.padEnd(13)} ${String(f.formato === 'decimal' ? f.valor.toFixed(4) : f.valor).padStart(8)}  ${f.concepto}${extra}`);
    }
  }
}
