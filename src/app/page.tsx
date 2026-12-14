'use client';

import { EstadoDatos, PanelParametros, SelectorFecha, useListo } from '@/components/Controles';
import { useDatos } from '@/components/DatosProvider';
import { Hero } from '@/components/Hero';
import { BarrasGestiones, Kpis, TablaSeccion } from '@/components/Resumen';
import { formatoFecha } from '@/lib/fechas';
import { valoresPorId } from '@/lib/resumen';

export default function PaginaResumen() {
  const d = useDatos();
  const listo = useListo();
  const valores = valoresPorId(d.secciones);
  return (
    <section className="ic-section">
      <Hero
        etiqueta="Gestiones PD · Resumen"
        titulo="Así va la gestión de cobro"
        mascota="prestamito_calculadora"
        bajada={
          d.dia && d.listado
            ? `Gestiones del ${formatoFecha(d.dia)} · ${d.listado.filas} cuentas en PD. Cada contacto a tiempo es apoyo para un cliente.`
            : 'Cobertura, promesas y vencidas de las cuentas en PD, en un vistazo.'
        }
      />
      <EstadoDatos />
      {d.dias.length > 0 && (
        <>
          <SelectorFecha />
          <PanelParametros />
        </>
      )}
      {listo && (
        <>
          <Kpis secciones={d.secciones} />
          {d.calculo!.gestionesIgnoradas > 0 && (
            <p className="ic-text-muted ic-mb-4">
              {d.calculo!.gestionesIgnoradas} gestiones del día no corresponden a cuentas del listado y no se cuentan.
            </p>
          )}
          <div className="ic-resumen-grid">
            <BarrasGestiones secciones={d.secciones} />
            {d.secciones.map((s, i) => (
              <TablaSeccion key={s.id} seccion={s} numero={i + 1} valores={valores} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
