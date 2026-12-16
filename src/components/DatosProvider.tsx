'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { PARAMETROS_DEFECTO, calcularColumnas, type ResultadoCalculo } from '@/lib/calculos';
import { formatoFecha } from '@/lib/fechas';
import { listadoCercano } from '@/lib/listados';
import { construirSecciones, type Seccion } from '@/lib/resumen';
import { useSesion } from '@/lib/sesion';
import { ErrorSesion, supabase, traerBienvenida, traerCargas, traerCuentas, traerDias, traerGestionesDelDia, type CargaBienvenida } from '@/lib/supabase';
import type { Carga, Cuenta, DiaGestion, Gestion, Parametros } from '@/lib/tipos';
import { useMob, type EstadoMob } from './useMob';

/** Cartera que se muestra en las pestañas: cuentas en PD, MOB de una cosecha o llamada de bienvenida. */
export type Cartera = 'pd' | 'mob' | 'bienvenida';

/** Resumen de la llamada de bienvenida (se lee al elegir esa cartera; solo trae cifras ya calculadas). */
export interface EstadoBienvenida {
  cargando: boolean;
  error: string | null;
  /** null: todavía no se leyó o no hay ninguno cargado. */
  carga: CargaBienvenida | null;
  leido: boolean;
}
const CLAVE_CARTERA = 'gestionespd.cartera';

/** Un día que se puede elegir: tiene gestiones, listado o ambos. */
export interface DiaDisponible {
  dia: string;
  gestiones: number;
  listado: Carga | null;
}

interface Estado {
  configurado: boolean;
  cartera: Cartera;
  elegirCartera: (c: Cartera) => void;
  /** Datos y cálculos MOB (se leen al elegir la cartera MOB). */
  mob: EstadoMob;
  bienvenida: EstadoBienvenida;
  cargando: boolean;
  error: string | null;
  /** Días con datos, del más reciente al más antiguo. */
  dias: DiaDisponible[];
  /** Fecha de gestión elegida (AAAA-MM-DD). */
  dia: string | null;
  elegirDia: (dia: string) => void;
  /** Listado de cuentas que se usa para el día: el del mismo día o, si no hay, el más cercano. */
  listado: Carga | null;
  /** Aviso cuando falta el listado o las gestiones del día elegido. */
  aviso: string | null;
  parametros: Parametros;
  setParametros: (p: Parametros) => void;
  /** Gestiones del día elegido (Fecha Actividad = día). */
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

const diaDe = (c: Carga) => c.fecha_archivo.slice(0, 10);

/** Une los días con gestiones y los días con listado (listados ordenados de más reciente a más antiguo). */
function unirDias(diasGestion: DiaGestion[], listados: Carga[]): DiaDisponible[] {
  const porDia = new Map<string, DiaDisponible>();
  for (const d of diasGestion) porDia.set(d.dia, { dia: d.dia, gestiones: d.gestiones, listado: null });
  for (const l of listados) {
    const d = porDia.get(diaDe(l)) ?? { dia: diaDe(l), gestiones: 0, listado: null };
    d.listado ??= l; // el primero es el más reciente del día
    porDia.set(d.dia, d);
  }
  return [...porDia.values()].sort((a, b) => b.dia.localeCompare(a.dia));
}

/** Listado para un día: el del mismo día; si no hay, el más reciente anterior; si tampoco, el más cercano
 * posterior. Es la misma regla con la que el script de carga filtró las gestiones (src/lib/listados.ts). */
function listadoPara(dia: string, listados: Carga[]): Carga | null {
  return listadoCercano(dia, listados, diaDe);
}

function textoAviso(dia: string | null, listado: Carga | null, gestionesDelDia: number): string | null {
  if (!dia) return null;
  const avisos: string[] = [];
  if (!listado) avisos.push('No hay ningún listado de cuentas cargado.');
  else if (diaDe(listado) !== dia) {
    avisos.push(`No hay listado de cuentas del ${formatoFecha(dia)}: se usa el del ${formatoFecha(diaDe(listado))}.`);
  }
  if (!gestionesDelDia) avisos.push(`No hay gestiones del ${formatoFecha(dia)}: todas las cuentas figuran sin gestión.`);
  return avisos.length ? avisos.join(' ') : null;
}

export function DatosProvider({ children }: { children: ReactNode }) {
  const { expirar } = useSesion();
  const [listados, setListados] = useState<Carga[]>([]);
  const [dias, setDias] = useState<DiaDisponible[]>([]);
  const [dia, setDia] = useState<string | null>(null);
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [gestiones, setGestiones] = useState<Gestion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [parametros, setParametros] = useState<Parametros>({ ...PARAMETROS_DEFECTO, fechaPromesa: '' });
  const [cartera, setCartera] = useState<Cartera>('pd');
  const mob = useMob(cartera === 'mob', parametros.umbralPagos, expirar);
  const [bienvenida, setBienvenida] = useState<EstadoBienvenida>({ cargando: false, error: null, carga: null, leido: false });

  // La cartera elegida se recuerda en el navegador.
  useEffect(() => {
    const guardada = localStorage.getItem(CLAVE_CARTERA);
    if (guardada === 'mob' || guardada === 'bienvenida') setCartera(guardada);
  }, []);

  // Resumen de bienvenida: la primera vez que se elige la cartera.
  useEffect(() => {
    if (cartera !== 'bienvenida' || bienvenida.leido || bienvenida.cargando || !supabase) return;
    setBienvenida((b) => ({ ...b, cargando: true, error: null }));
    traerBienvenida()
      .then((carga) => setBienvenida({ cargando: false, error: null, carga, leido: true }))
      .catch((e: Error) => {
        if (e instanceof ErrorSesion) expirar();
        setBienvenida({ cargando: false, error: e instanceof ErrorSesion ? null : e.message, carga: null, leido: true });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartera]);
  function elegirCartera(c: Cartera) {
    setCartera(c);
    localStorage.setItem(CLAVE_CARTERA, c);
  }

  const listado = dia ? listadoPara(dia, listados) : null;
  const gestionesDelDia = dias.find((d) => d.dia === dia)?.gestiones ?? 0;

  function elegirDia(nuevo: string) {
    setDia(nuevo);
    // Como en el proyecto Python (fecha_promesa = "hoy" el día de la corrida), el rango arranca en el día elegido.
    setParametros((p) => ({ ...p, fechaPromesa: nuevo }));
  }

  // Días disponibles y listados cargados
  useEffect(() => {
    if (!supabase) {
      setCargando(false);
      return;
    }
    Promise.all([traerCargas(), traerDias()])
      .then(([cs, ds]) => {
        const ls = cs.filter((c) => c.tipo === 'cuentas');
        const todos = unirDias(ds, ls);
        setListados(ls);
        setDias(todos);
        if (todos.length) elegirDia(todos[0].dia);
        else setCargando(false);
      })
      .catch((e: Error) => {
        if (e instanceof ErrorSesion) return expirar(); // sin sesión válida: al login con el aviso
        setError(e.message);
        setCargando(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cuentas del listado y gestiones del día elegido
  const listadoId = listado?.id ?? null;
  useEffect(() => {
    if (dia === null) return;
    let vigente = true;
    setCargando(true);
    setError(null);
    Promise.all([
      listadoId === null ? Promise.resolve([]) : traerCuentas(listadoId),
      gestionesDelDia ? traerGestionesDelDia(dia) : Promise.resolve([]),
    ])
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dia, listadoId, gestionesDelDia]);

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
    cartera,
    elegirCartera,
    mob,
    bienvenida,
    cargando,
    error,
    dias,
    dia,
    elegirDia,
    listado,
    aviso: textoAviso(dia, listado, gestionesDelDia),
    parametros,
    setParametros,
    gestiones,
    calculo,
    secciones,
    errorCalculo,
  };

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
