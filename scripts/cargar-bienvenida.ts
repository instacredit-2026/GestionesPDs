/**
 * Llamada de bienvenida: calcula en local el resumen de cuentas formalizadas vs llamadas y sube SOLO el resultado
 * (cantidades y montos agrupados) a Supabase, tabla bienvenida_resumen. Los archivos no salen de este equipo.
 *
 * Archivos en INPUT/Llamada Bienvenida/ (se usa el más reciente de cada uno):
 *   Bitacoras Formalizada AAAA-MM-DD-AAAA-MM-DD.xlsx   (# de solicitud, Suc_Origen, Monto_Colocado, …)
 *   Gestiones LLamadas AAAA-MM-DD_AAAA-MM-DD.csv        (NUMERO DE SOLICITUD, ESTATUS DE LLAMADA, Hora Intento, …)
 *
 *   npm run cargar:bienvenida                 calcula y reemplaza el resumen en Supabase
 *   npm run cargar:bienvenida -- --validar    solo calcula y lo muestra, sin conectarse a Supabase
 *
 * Usa SUPABASE_SERVICE_ROLE_KEY del archivo .env (nunca se envía al navegador).
 */

import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { calcularBienvenida, type GrupoBienvenida } from '../src/lib/bienvenida';
import { ErrorEntrada } from '../src/lib/lectura';
import { archivosBienvenida, leerBitacora, leerLlamadas } from './archivos';

const soloValidar = process.argv.slice(2).includes('--validar');

const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)} %` : '–');
const dinero = (n: number) => `$${Math.round(n).toLocaleString('es-PA')}`;

function tabla(titulo: string, grupos: GrupoBienvenida[]): void {
  console.log(`\n  ${titulo}`);
  for (const g of grupos) {
    console.log(
      `    ${g.clave.padEnd(34).slice(0, 34)} ${String(g.cuentas).padStart(5)} cuentas  ${String(g.gestionadas).padStart(5)} gestionadas (${pct(g.gestionadas, g.cuentas).padStart(7)})  ${dinero(g.monto).padStart(12)}`,
    );
  }
}

async function main(): Promise<number> {
  console.log(soloValidar ? 'LLAMADA DE BIENVENIDA · VALIDACIÓN (sin Supabase)' : 'LLAMADA DE BIENVENIDA · CALCULAR Y CARGAR');
  const { bitacora, llamadas, ignorados } = archivosBienvenida();
  if (!bitacora) throw new ErrorEntrada('No hay bitácora de formalizadas en INPUT/Llamada Bienvenida (nombre "Bitacoras … .xlsx").');
  if (!llamadas) throw new ErrorEntrada('No hay archivo de gestiones de llamadas en INPUT/Llamada Bienvenida (nombre "Gestiones … .csv").');
  if (ignorados.length) console.warn(`  Se ignoran: ${ignorados.join(', ')}`);

  const b = leerBitacora(bitacora);
  for (const a of b.advertencias) console.warn(`  ⚠ ${bitacora.nombre}: ${a}`);
  const l = leerLlamadas(llamadas);
  for (const a of l.advertencias) console.warn(`  ⚠ ${llamadas.nombre}: ${a}`);

  const r = calcularBienvenida(b.filas, l.filas);
  const t = r.totales;
  console.log(`  Bitácora:  ${bitacora.nombre}`);
  console.log(`  Llamadas:  ${llamadas.nombre}`);
  console.log(`\n  Cuentas formalizadas          ${t.cuentas}   (${dinero(t.monto)})`);
  console.log(`  Solicitudes con llamadas      ${t.solicitudesLlamadas}   (${t.gestiones} intentos)`);
  console.log(`  Formalizadas gestionadas      ${t.gestionadas}   ${pct(t.gestionadas, t.cuentas)}   (${dinero(t.montoGestionado)})`);
  console.log(`  Formalizadas sin llamada      ${t.sinGestion}`);
  console.log(`  Hasta el corte (${t.corte ?? '–'})   ${t.gestionadasHastaCorte} de ${t.cuentasHastaCorte} gestionadas   ${pct(t.gestionadasHastaCorte, t.cuentasHastaCorte)}`);
  console.log(`  Formalizadas contactadas      ${t.contactadas}   ${pct(t.contactadas, t.cuentas)}`);
  console.log(`  Llamadas fuera de la bitácora ${t.solicitudesFuera} solicitudes (${t.gestionesFuera} intentos)`);
  tabla('Por sucursal', r.porSucursal);
  tabla('Por medio de captación', r.porMedio);
  tabla('Por categoría', r.porCategoria);
  tabla('Por fecha de formalización', r.porFecha);
  console.log('\n  Estatus de llamada (cuentas de la bitácora)');
  for (const e of r.porEstatus) console.log(`    ${e.estatus.padEnd(20)} ${String(e.intentos).padStart(5)} intentos  ${String(e.ultimo).padStart(5)} como último estatus`);

  if (soloValidar) {
    console.log('\nListo (no se cambió nada en Supabase).');
    return 0;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !clave) throw new ErrorEntrada('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el archivo .env.');
  const db = createClient(url, clave, { auth: { persistSession: false } });

  // Primero inserta el nuevo y luego borra los anteriores: si algo falla, el sitio sigue mostrando el último.
  const nuevo = await db
    .from('bienvenida_resumen')
    .insert({
      archivo_bitacora: bitacora.nombre,
      archivo_llamadas: llamadas.nombre,
      formalizado_desde: r.formalizacion?.desde ?? null,
      formalizado_hasta: r.formalizacion?.hasta ?? null,
      datos: r,
    })
    .select('id')
    .single();
  if (nuevo.error) {
    throw new Error(`No se pudo guardar el resumen (¿se aplicó la migración con "npx supabase db push"?): ${nuevo.error.message}`);
  }
  const borrado = await db.from('bienvenida_resumen').delete().neq('id', nuevo.data.id);
  if (borrado.error) throw new Error(`Se guardó el resumen nuevo, pero no se pudieron borrar los anteriores: ${borrado.error.message}`);
  console.log('\n✔ Resumen de llamada de bienvenida cargado (solo cifras agrupadas; ningún dato de clientes).');
  return 0;
}

main()
  .then((codigo) => process.exit(codigo))
  .catch((e) => {
    console.error(e instanceof ErrorEntrada ? `Error: ${e.message}` : e);
    process.exit(2);
  });
