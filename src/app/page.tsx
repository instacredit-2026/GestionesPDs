'use client';

import { Fragment } from 'react';

import { Bienvenida } from '@/components/Bienvenida';
import { EstadoDatos, PanelParametros, SelectorFecha, useHayDatos, useListo } from '@/components/Controles';
import { useDatos } from '@/components/DatosProvider';
import { Hero } from '@/components/Hero';
import { BarrasGestiones, Kpis, KpisMob, TablaSeccion } from '@/components/Resumen';
import { formatoFecha } from '@/lib/fechas';
import { valoresPorId } from '@/lib/resumen';

export default function PaginaResumen() {
  const d = useDatos();
  const listo = useListo();
  const hayDatos = useHayDatos();
  const esMob = d.cartera === 'mob';
  const esBienvenida = d.cartera === 'bienvenida';
  const rb = d.bienvenida.carga?.datos ?? null;
  const secciones = esMob ? d.mob.secciones : d.secciones;
  const valores = valoresPorId(secciones);
  return (
    <section className="ic-section">
      <Hero
        etiqueta={esBienvenida ? 'Llamada de bienvenida · Resumen' : esMob ? 'MOB de cosecha · Resumen' : 'Gestiones PD · Resumen'}
        titulo={esBienvenida ? 'Así va la Llamada de Bienvenida' : 'Así va la Coreografía de Cobro'}
        mascota="prestamito_calculadora"
        bajada={
          esBienvenida
            ? rb
              ? `Formalizadas del ${formatoFecha(rb.formalizacion?.desde)} al ${formatoFecha(rb.formalizacion?.hasta)} · ${rb.totales.cuentas} cuentas · llamadas hasta el ${formatoFecha(rb.llamadas?.hasta, true)}.`
              : 'Cuentas formalizadas del mes y sus llamadas de bienvenida.'
            : esMob
            ? d.mob.listado
              ? `${d.mob.etiqueta} · cosecha ${d.mob.cosechas.map((c) => formatoFecha(c)).join(', ')} · ${d.mob.listado.filas} cuentas · ${d.mob.gestiones.length} gestiones en total.`
              : 'Cuentas y gestiones de los MOB de una cosecha.'
            : d.dia && d.listado
            ? `Gestiones del ${formatoFecha(d.dia)} · ${d.listado.filas} cuentas en PD. Cada contacto a tiempo es apoyo para un cliente.`
            : 'Cobertura, promesas y vencidas de las cuentas en PD, en un vistazo.'
        }
      />
      <EstadoDatos />
      <SelectorFecha />
      {hayDatos && <PanelParametros />}
      {listo && esBienvenida && rb && <Bienvenida r={rb} />}
      {listo && !esBienvenida && (
        <>
          {esMob ? <KpisMob secciones={secciones} etiqueta={d.mob.etiqueta ?? 'MOB'} /> : <Kpis secciones={secciones} />}
          {!esMob && d.calculo!.gestionesIgnoradas > 0 && (
            <p className="ic-text-muted ic-mb-4">
              {d.calculo!.gestionesIgnoradas} gestiones del día no corresponden a cuentas del listado y no se cuentan.
            </p>
          )}
          {esMob ? (
            <div className="ic-resumen-grid">
              <BarrasGestiones secciones={secciones} />
              {secciones.map((s) => (
                <TablaSeccion key={s.id} seccion={s} valores={valores} />
              ))}
            </div>
          ) : (
            // PD: "Cantidad de gestiones por PD" va primero (lugar de la gráfica) y la gráfica toma su lugar.
            <div className="ic-resumen-grid">
              {[
                ...secciones.filter((s) => s.id === 'gestiones'),
                ...secciones.filter((s) => s.id !== 'gestiones'),
              ].map((s, i) => (
                <Fragment key={s.id}>
                  <TablaSeccion seccion={s} valores={valores} />
                  {i === 1 && <BarrasGestiones secciones={secciones} />}
                </Fragment>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
