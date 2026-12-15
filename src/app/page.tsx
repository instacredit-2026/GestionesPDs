'use client';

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
  const secciones = esMob ? d.mob.secciones : d.secciones;
  const valores = valoresPorId(secciones);
  return (
    <section className="ic-section">
      <Hero
        etiqueta={esMob ? 'MOB de cosecha · Resumen' : 'Gestiones PD · Resumen'}
        titulo="Así va la Coreografía de Cobro"
        mascota="prestamito_calculadora"
        bajada={
          esMob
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
      {listo && (
        <>
          {esMob ? <KpisMob secciones={secciones} etiqueta={d.mob.etiqueta ?? 'MOB'} /> : <Kpis secciones={secciones} />}
          {!esMob && d.calculo!.gestionesIgnoradas > 0 && (
            <p className="ic-text-muted ic-mb-4">
              {d.calculo!.gestionesIgnoradas} gestiones del día no corresponden a cuentas del listado y no se cuentan.
            </p>
          )}
          <div className="ic-resumen-grid">
            <BarrasGestiones secciones={secciones} />
            {secciones.map((s, i) => (
              <TablaSeccion key={s.id} seccion={s} numero={i + 1} valores={valores} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
