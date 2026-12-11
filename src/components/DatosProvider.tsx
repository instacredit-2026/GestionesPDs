'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { PARAMETROS_DEFECTO, calcularColumnas, type ResultadoCalculo } from '@/lib/calculos';
import { construirSecciones, type Seccion } from '@/lib/resumen';
import { useSesion } from '@/lib/sesion';
import { ErrorSesion, supabase, traerCargas, traerCuentas, traerGestiones } from '@/lib/supabase';
import type { Carga, Cuenta, Gestion, Parametros } from '@/lib/tipos';

interface Estado {
  configurado: boolean;
  cargando: boolean;
  error: string | null;
  listados: Carga[];
  archivosGestiones: Carga[];
  listado: Carga | null;
  archivoGestiones: Carga | null;
  /** Aviso cuando no hay archivo de gestiones del mismo día que el listado. */
  avisoGestiones: string | null;
  elegirListado: (id: number) => void;
  elegirGestiones: (id: number) => void;
  parametros: Parametros;
  setParametros: (p: Parametros) => void;
  gestiones: Gestion[];
  calculo: ResultadoCalculo | null;
  secciones: Seccion[];
  /** Error de cálculo (p. ej. patrón de correo inválido). */
  errorCalculo: string | null;
}

const Contexto = createContext<Estado | null>(null);

export function useDatos(): Estado {
  const e = useContext(Contexto);
  if (!e) throw new Error('useDatos debe usarse dentro de DatosProvider');
  return e;
}

/** Archivo de gestiones para un listado (lista ordenada de más reciente a más antiguo): el último del
 * mismo día; si no hay, el más reciente anterior. */
function emparejar(listado: Carga, gestiones: Carga[]): Carga | null {
  const dia = listado.fecha_archivo.slice(0, 10);
  return gestiones.find((g) => g.fecha_archivo.slice(0, 10) <= dia) ?? null;
}

function textoAviso(listado: Carga | null, gestiones: Carga | null): string | null {
  if (!listado) return null;
  const dia = listado.fecha_archivo.slice(0, 10);
  if (!gestiones) return `No hay archivos de gestiones del ${dia} ni anteriores: todas las cuentas figuran sin gestión.`;
  if (gestiones.fecha_archivo.slice(0, 10) === dia) return null;
  return `El archivo de gestiones (${gestiones.archivo}) no es del mismo día que el listado (${dia}).`;
}

export function DatosProvider({ children }: { children: ReactNode }) {
  const { expirar } = useSesion();
  const [cargas, setCargas] = useState<Carga[]>([]);
  const [listadoId, setListadoId] = useState<number | null>(null);
  const [gestionesId, setGestionesId] = useState<number | null>(null);
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [gestiones, setGestiones] = useState<Gestion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [parametros, setParametros] = useState<Parametros>({ ...PARAMETROS_DEFECTO, fechaPromesa: '' });

  const listados = useMemo(() => cargas.filter((c) => c.tipo === 'cuentas'), [cargas]);
  const archivosGestiones = useMemo(() => cargas.filter((c) => c.tipo === 'gestiones'), [cargas]);
  const listado = listados.find((c) => c.id === listadoId) ?? null;
  const archivoGestiones = archivosGestiones.find((c) => c.id === gestionesId) ?? null;

  function elegirListado(id: number, lista = listados, archivosG = archivosGestiones) {
    const l = lista.find((c) => c.id === id);
    if (!l) return;
    setListadoId(id);
    setGestionesId(emparejar(l, archivosG)?.id ?? null);
    // Como en el proyecto Python (fecha_promesa = "hoy" el día de la corrida), el rango arranca en la fecha del listado.
    setParametros((p) => ({ ...p, fechaPromesa: l.fecha_archivo.slice(0, 10) }));
  }

  // Lista de archivos cargados
  useEffect(() => {
    if (!supabase) {
      setCargando(false);
      return;
    }
    traerCargas()
      .then((cs) => {
        setCargas(cs);
        const ls = cs.filter((c) => c.tipo === 'cuentas');
        if (ls.length) elegirListado(ls[0].id, ls, cs.filter((c) => c.tipo === 'gestiones'));
        else setCargando(false);
      })
      .catch((e: Error) => {
        if (e instanceof ErrorSesion) return expirar(); // sin sesión válida: al login con el aviso
        setError(e.message);
        setCargando(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Datos del listado y del archivo de gestiones elegidos
  useEffect(() => {
    if (listadoId === null) return;
    let vigente = true;
    setCargando(true);
    setError(null);
    Promise.all([traerCuentas(listadoId), gestionesId === null ? Promise.resolve([]) : traerGestiones(gestionesId)])
      .then(([c, g]) => {
        if (!vigente) return;
        setCuentas(c);
        setGestiones(g);
      })
      .catch((e: Error) => {
        if (!vigente) return;
        if (e instanceof ErrorSesion) expirar();
        else setError(e.message);
      })
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
  }, [listadoId, gestionesId]);

  const { calculo, secciones, errorCalculo } = useMemo(() => {
    if (!parametros.fechaPromesa) return { calculo: null, secciones: [], errorCalculo: null };
    try {
      const r = calcularColumnas(cuentas, gestiones, parametros);
      return { calculo: r, secciones: construirSecciones(r.cuentas, parametros), errorCalculo: null };
    } catch (e) {
      return { calculo: null, secciones: [], errorCalculo: (e as Error).message };
    }
  }, [cuentas, gestiones, parametros]);

  const valor: Estado = {
    configurado: supabase !== null,
    cargando,
    error,
    listados,
    archivosGestiones,
    listado,
    archivoGestiones,
    avisoGestiones: textoAviso(listado, archivoGestiones),
    elegirListado: (id) => elegirListado(id),
    elegirGestiones: (id) => setGestionesId(id),
    parametros,
    setParametros,
    gestiones,
    calculo,
    secciones,
    errorCalculo,
  };

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
