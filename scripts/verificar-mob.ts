/**
 * Calcula el resumen MOB con los archivos MOB locales de INPUT (sin Supabase) y, si se indica, lo compara
 * cuenta por cuenta con el Excel que genera proyecto-Gestiones-Cosecha (hoja "Cuentas").
 *
 *   npm run verificar:mob
 *   npm run verificar:mob -- --excel "C:/…/OUTPUT/Resumen de cuentas/Resumen de cuentas Listados de cuentas MOB 2 OCT.xlsx"
 *
 * Otros parámetros: --umbral-pagos X (1 = 100 %).
 */

import { readFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import { serialAFecha } from '../src/lib/fechas';
import { calcularMob, construirSeccionesMob } from '../src/lib/mob-calculos';
import { valoresPorId } from '../src/lib/resumen';
import { leerCuentasMob, leerGestiones, listarArchivos } from './archivos';

const args = process.argv.slice(2);
const opcion = (n: string) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const umbral = Number(opcion('umbral-pagos') ?? 1);

const { archivos } = listarArchivos('mob');
const aListado = archivos.filter((a) => a.tipo === 'cuentas').at(-1);
const aGestiones = archivos.filter((a) => a.tipo === 'gestiones').at(-1);
if (!aListado || !aGestiones) throw new Error('Faltan el listado MOB o el archivo de gestiones MOB en INPUT.');

const cuentas = leerCuentasMob(aListado).filas;
const llaves = new Set(cuentas.map((c) => c.llave));
const g = leerGestiones(aGestiones, (k) => llaves.has(k));
const r = calcularMob(cuentas, g.filas, umbral);
const secciones = construirSeccionesMob(r.cuentas, umbral);

console.log(`Listado:   ${aListado.nombre} (${cuentas.length} cuentas)`);
console.log(`Gestiones: ${aGestiones.nombre} (${g.filas.length} de ${g.total} filas)\n`);
for (const s of secciones) {
  console.log(s.titulo);
  for (const f of s.filas) {
    const extra = f.extraId ? `   [${f.extraId} = ${f.extraValor}]` : '';
    console.log(`  ${f.id.padEnd(11)} ${String(f.formato === 'decimal' ? f.valor.toFixed(4) : f.valor).padStart(8)}  ${f.concepto}${extra}`);
  }
}

const excel = opcion('excel');
if (excel) {
  const libro = XLSX.read(readFileSync(excel), { type: 'buffer' });
  const ref = XLSX.utils.sheet_to_json<Record<string, unknown>>(libro.Sheets['Cuentas'], { raw: true, defval: null });
  const fecha = (v: unknown, dia = false) => (v === null ? null : (serialAFecha(Number(v)) ?? '').slice(0, dia ? 10 : 19));
  let diferencias = 0;
  for (const x of ref) {
    const c = r.cuentas.find((y) => y.llave === String(x.Llave));
    const esperado = {
      cantidad_gestiones: x.Cantidad_Gestiones, fecha_gestion: fecha(x.Fecha_Gestion), tiene_fecha_gestion: x.Tiene_Fecha_Gestion,
      estado_pago: x.Estado_Pago, tiene_promesa: x.Tiene_Promesa, promesa_fecha: fecha(x.Promesa_Fecha, true),
    };
    const distintos = Object.entries(esperado).filter(([k, v]) => !c || (c as unknown as Record<string, unknown>)[k] !== v);
    if (distintos.length) {
      diferencias += 1;
      console.log(`✖ ${x.Llave}: ${distintos.map(([k, v]) => `${k} Excel=${v} sitio=${c ? (c as unknown as Record<string, unknown>)[k] : '(no está)'}`).join(' · ')}`);
    }
  }
  console.log(`\nComparación con el Excel: ${ref.length} cuentas, ${diferencias} con diferencias${diferencias ? '' : ' ✔'}`);
}
