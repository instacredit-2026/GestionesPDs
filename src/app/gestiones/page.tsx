'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { SoloResumenBienvenida } from '@/components/Bienvenida';
import { EstadoDatos, SelectorFecha, useListo } from '@/components/Controles';
import { useDatos } from '@/components/DatosProvider';
import { Hero } from '@/components/Hero';
import { compilarPatron } from '@/lib/calculos';
import { formatoFecha } from '@/lib/fechas';
import { useSesion } from '@/lib/sesion';
import { ErrorSesion, traerGestionesDeLlave, traerGestionesMobDeLlave } from '@/lib/supabase';
import type { Gestion } from '@/lib/tipos';

const POR_PAGINA = 100;

function Gestiones() {
  const d = useDatos();
  const listo = useListo();
  const esMob = d.cartera === 'mob';
  const router = useRouter();
  const llave = (useSearchParams().get('llave') ?? '').toUpperCase();
  const [soloListado, setSoloListado] = useState(true);
  const [buscar, setBuscar] = useState('');
  const [pagina, setPagina] = useState(0);
  const { expirar } = useSesion();
  // Historial de una Llave: todas sus gestiones cargadas, de todos los días (de la cartera elegida).
  const [historial, setHistorial] = useState<{ llave: string; mob: boolean; filas: Gestion[] } | null>(null);
  const [errorHistorial, setErrorHistorial] = useState<string | null>(null);

  useEffect(() => {
    if (!llave) return;
    let vigente = true;
    setErrorHistorial(null);
    const pedido = esMob ? traerGestionesMobDeLlave(llave) : traerGestionesDeLlave(llave);
    pedido
      .then((filas) => vigente && setHistorial({ llave, mob: esMob, filas }))
      .catch((e: Error) => {
        if (!vigente) return;
        if (e instanceof ErrorSesion) expirar();
        else setErrorHistorial(e.message);
      });
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llave, esMob]);
  const historialListo = historial?.llave === llave && historial.mob === esMob ? historial.filas : null;

  const cuenta = llave && !esMob ? d.calculo?.cuentas.find((c) => c.llave === llave) : undefined;
  const cuentaMob = llave && esMob ? d.mob.calculo?.cuentas.find((c) => c.llave === llave) : undefined;
  const regexCorreo = useMemo(() => {
    try {
      return compilarPatron(d.parametros.patronCorreo);
    } catch {
      return null;
    }
  }, [d.parametros.patronCorreo]);

  const filas = useMemo(() => {
    if (llave) return historialListo ?? [];
    // MOB: las gestiones ya se cargaron filtradas a los créditos del listado.
    const base = esMob ? (d.mob.calculo?.gestionesDelListado ?? []) : soloListado ? (d.calculo?.gestionesDelListado ?? []) : d.gestiones;
    const q = buscar.trim().toUpperCase();
    return base.filter(
      (g) => !q || [g.llave, g.nombre_cliente, g.usuario_registro, g.codigo_accion, g.comentarios].some((x) => (x ?? '').toUpperCase().includes(q)),
    );
  }, [d.calculo, d.gestiones, d.mob.calculo, esMob, soloListado, llave, buscar, historialListo]);
  const titulo = esMob ? 'MOB de cosecha' : 'Gestiones PD';
  const paginas = Math.max(1, Math.ceil(filas.length / POR_PAGINA));
  const pag = Math.min(pagina, paginas - 1);
  const visibles = filas.slice(pag * POR_PAGINA, (pag + 1) * POR_PAGINA);

  return (
    <section className="ic-section">
      <Hero
        etiqueta={llave ? `${titulo} · Historial de cuenta` : `${titulo} · ${esMob ? 'Todas las gestiones' : 'Gestiones del día'}`}
        titulo={llave ? `Gestiones de ${llave}` : 'Gestiones'}
        mascota="prestamito_pensando"
        bajada={
          llave
            ? 'Todo lo que se ha hecho con esta cuenta, en orden, en todos los días cargados.'
            : esMob
              ? 'Las gestiones de los créditos de la cosecha. Hacé clic en una Llave para ver su historial.'
              : 'Las gestiones de la fecha elegida. Hacé clic en una Llave para ver su historial.'
        }
      >
        {llave && (
          <button type="button" className="ic-btn ic-btn--light" onClick={() => router.push('/gestiones/')}>
            Ver todas
          </button>
        )}
      </Hero>
      <EstadoDatos />
      <SelectorFecha />
      {listo && (
        <>
          {llave && cuenta && (
            <div className="ic-card ic-mb-4">
              <div className="ic-ficha">
                <span><b>Asesor:</b> {cuenta.asesor}</span>
                <span><b>Canal:</b> {cuenta.canal}</span>
                <span><b>Corte:</b> {formatoFecha(cuenta.primera_cuota)}</span>
                <span><b>Pagos:</b> {cuenta.pagos === null ? '–' : `${(cuenta.pagos * 100).toFixed(1).replace('.', ',')} %`}</span>
                <span><b>Promesa:</b> {formatoFecha(cuenta.promesa_fecha) || '–'} ({cuenta.estatus_promesa})</span>
                <span><b>Primera gestión:</b> {formatoFecha(cuenta.fecha_gestion, true) || 'sin gestión'}</span>
              </div>
            </div>
          )}
          {llave && cuentaMob && (
            <div className="ic-card ic-mb-4">
              <div className="ic-ficha">
                <span><b>Cliente:</b> {cuentaMob.cliente}</span>
                <span><b>Tipo:</b> {cuentaMob.tipo_credito}</span>
                <span><b>Sucursal:</b> {cuentaMob.suc_origen}</span>
                <span><b>Pagos:</b> {cuentaMob.pagos === null ? '–' : `${(cuentaMob.pagos * 100).toFixed(1).replace('.', ',')} %`} ({cuentaMob.estado_pago})</span>
                <span><b>Promesa:</b> {formatoFecha(cuentaMob.promesa_fecha) || '–'}</span>
                <span><b>Última gestión:</b> {formatoFecha(cuentaMob.fecha_gestion, true) || 'sin gestión'}</span>
              </div>
            </div>
          )}
          {llave && esMob && !cuentaMob && <div className="ic-alert ic-alert--info ic-mb-4">La Llave {llave} no está en el listado MOB.</div>}
          {llave && !esMob && !cuenta && <div className="ic-alert ic-alert--info ic-mb-4">La Llave {llave} no está en el listado de la fecha elegida.</div>}
          {llave && errorHistorial && <div className="ic-alert ic-alert--danger ic-mb-4">{errorHistorial}</div>}
          {llave && !historialListo && !errorHistorial && <p className="ic-text-muted" aria-live="polite">Cargando historial…</p>}
          <div className="ic-toolbar">
            {!llave && (
              <div className="ic-field ic-field--buscar">
                <input
                  id="buscar-g"
                  className="ic-input"
                  placeholder=" "
                  value={buscar}
                  onChange={(e) => {
                    setBuscar(e.target.value);
                    setPagina(0);
                  }}
                />
                <label className="ic-field__label" htmlFor="buscar-g">
                  Buscar Llave, usuario, comentario
                </label>
              </div>
            )}
            {!llave && !esMob && (
              <label className="ic-check">
                <input type="checkbox" checked={soloListado} onChange={(e) => setSoloListado(e.target.checked)} />
                Solo cuentas del listado
              </label>
            )}
          </div>
          <p className="ic-text-muted">
            {filas.length} gestión(es){regexCorreo && ' · resaltadas las que cuentan como envío de correo'}
          </p>
          <div className="ic-table-wrap">
            <table className="ic-table ic-table--compacta">
              <thead>
                <tr>
                  <th className="ic-num">#</th>
                  <th>Llave</th>
                  <th>Cliente</th>
                  <th>Fecha y hora</th>
                  <th>Acción</th>
                  <th>Resultado</th>
                  <th>Usuario</th>
                  <th>Comentarios</th>
                  <th>Estatus promesa</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((g) => {
                  const correo = regexCorreo?.test(g.comentarios) ?? false;
                  return (
                    <tr key={`${g.carga_id}-${g.orden}`} className={correo ? 'ic-fila-correo' : undefined}>
                      <td className="ic-num">{g.indice}</td>
                      <td>
                        <Link href={`/gestiones/?llave=${encodeURIComponent(g.llave)}`}>{g.llave}</Link>
                      </td>
                      <td>{g.nombre_cliente}</td>
                      <td className="ic-nowrap">{formatoFecha(g.fecha_completa, true)}</td>
                      <td>
                        <span className={`ic-badge ${['VCD', 'VOC'].includes((g.codigo_accion ?? '').trim().toUpperCase()) ? 'ic-badge--success' : 'ic-badge--info'}`}>
                          {g.codigo_accion}
                        </span>
                      </td>
                      <td>{g.codigo_resultado}</td>
                      <td>{g.usuario_registro}</td>
                      <td className="ic-comentario">{g.comentarios}</td>
                      <td>{g.estatus_promesa}</td>
                    </tr>
                  );
                })}
                {!visibles.length && (
                  <tr className="ic-table__empty">
                    <td colSpan={9}>No hay gestiones.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {paginas > 1 && (
            <div className="ic-flex ic-items-center ic-justify-center ic-gap-4 ic-mt-4">
              <button type="button" className="ic-btn ic-btn--secondary ic-btn--sm" disabled={pag === 0} onClick={() => setPagina(pag - 1)}>
                Anterior
              </button>
              <span>
                Página {pag + 1} de {paginas}
              </span>
              <button
                type="button"
                className="ic-btn ic-btn--secondary ic-btn--sm"
                disabled={pag >= paginas - 1}
                onClick={() => setPagina(pag + 1)}
              >
                Siguiente
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default function PaginaGestiones() {
  const { cartera } = useDatos();
  if (cartera === 'bienvenida') return <SoloResumenBienvenida />;
  return (
    <Suspense fallback={<p className="ic-text-muted">Cargando…</p>}>
      <Gestiones />
    </Suspense>
  );
}
