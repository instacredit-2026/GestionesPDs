'use client';

import { useEffect, useMemo, useState } from 'react';
import { calcularMob, construirSeccionesMob, type ResultadoMob } from '@/lib/mob-calculos';
import type { CargaMob, CuentaMob } from '@/lib/mob';
import type { Seccion } from '@/lib/resumen';
import { ErrorSesion, supabase, traerCargasMob, traerCuentasMob, traerGestionesMob } from '@/lib/supabase';
import type { Gestion } from '@/lib/tipos';

export interface EstadoMob {
  cargando: boolean;
  error: string | null;
  /** Etiquetas cargadas (MOB2, MOB3, …) y la elegida. */
  etiquetas: string[];
  etiqueta: string | null;
  elegirEtiqueta: (e: string) => void;
  listado: CargaMob | null;
  archivoGestiones: CargaMob | null;
  /** Todas las gestiones del MOB elegido, sin separar por fecha (así calcula el Excel de cosecha). */
  gestiones: Gestion[];
  /** Valores de "cosecha" del listado (AAAA-MM-DD), de menor a mayor. */
  cosechas: string[];
  /** Fecha de actividad más antigua y más reciente de las gestiones (null si no hay). */
  rango: { desde: string; hasta: string } | null;
  calculo: ResultadoMob | null;
  secciones: Seccion[];
}

/**
 * Datos MOB: se leen de Supabase la primera vez que se activa la cartera MOB (son pocos: se traen completos)
 * y se recalculan en el navegador al cambiar el umbral de pagos. Las gestiones van todas juntas, sin filtro de fecha.
 */
export function useMob(activa: boolean, umbral: number, expirar: () => void): EstadoMob {
  const [cargas, setCargas] = useState<CargaMob[] | null>(null);
  const [etiqueta, setEtiqueta] = useState<string | null>(null);
  const [cuentas, setCuentas] = useState<CuentaMob[]>([]);
  const [gestiones, setGestiones] = useState<Gestion[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const etiquetas = useMemo(() => [...new Set((cargas ?? []).map((c) => c.mob))].sort(), [cargas]);
  const delMob = (cargas ?? []).filter((c) => c.mob === etiqueta); // de más reciente a más antiguo
  const listado = delMob.find((c) => c.tipo === 'cuentas') ?? null;
  const archivoGestiones = delMob.find((c) => c.tipo === 'gestiones') ?? null;

  function fallar(e: Error) {
    if (e instanceof ErrorSesion) expirar();
    else setError(e.message);
  }

  // Lista de archivos MOB: la primera vez que se activa la cartera.
  useEffect(() => {
    if (!activa || cargas !== null || !supabase) return;
    setCargando(true);
    traerCargasMob()
      .then((cs) => {
        setCargas(cs);
        const primera = [...new Set(cs.map((c) => c.mob))].sort().at(-1) ?? null;
        setEtiqueta(primera);
        if (!primera) setCargando(false);
      })
      .catch((e: Error) => {
        fallar(e);
        setCargando(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activa]);

  // Cuentas y gestiones del MOB elegido.
  const listadoId = listado?.id ?? null;
  const gestionesId = archivoGestiones?.id ?? null;
  useEffect(() => {
    if (listadoId === null) return;
    let vigente = true;
    setCargando(true);
    setError(null);
    Promise.all([traerCuentasMob(listadoId), gestionesId === null ? Promise.resolve([]) : traerGestionesMob(gestionesId)])
      .then(([c, g]) => {
        if (!vigente) return;
        setCuentas(c);
        setGestiones(g);
      })
      .catch((e: Error) => vigente && fallar(e))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listadoId, gestionesId]);

  const cosechas = useMemo(
    () => [...new Set(cuentas.map((c) => c.cosecha).filter((x): x is string => x !== null))].sort(),
    [cuentas],
  );
  const rango = useMemo(() => {
    let desde: string | null = null;
    let hasta: string | null = null;
    for (const g of gestiones) {
      if (!desde || g.dia_gestion < desde) desde = g.dia_gestion;
      if (!hasta || g.dia_gestion > hasta) hasta = g.dia_gestion;
    }
    return desde && hasta ? { desde, hasta } : null;
  }, [gestiones]);

  const { calculo, secciones } = useMemo(() => {
    if (!listado) return { calculo: null, secciones: [] };
    const r = calcularMob(cuentas, gestiones, umbral);
    return { calculo: r, secciones: construirSeccionesMob(r.cuentas, umbral) };
  }, [listado, cuentas, gestiones, umbral]);

  return {
    cargando,
    error,
    etiquetas,
    etiqueta,
    elegirEtiqueta: setEtiqueta,
    listado,
    archivoGestiones,
    gestiones,
    cosechas,
    rango,
    calculo,
    secciones,
  };
}
