/**
 * Qué Listado de cuentas en PD corresponde a un día de gestión. La usan el script de carga (para filtrar las
 * gestiones antes de subirlas) y el sitio (para calcular el resumen), así ambos usan el mismo listado.
 *
 * Regla: el listado del mismo día; si no hay, el más reciente anterior; si tampoco, el más cercano posterior.
 */
export function listadoCercano<T>(dia: string, listados: readonly T[], diaDe: (l: T) => string): T | null {
  let anterior: T | null = null;
  let posterior: T | null = null;
  for (const l of listados) {
    const d = diaDe(l);
    if (d <= dia) {
      if (!anterior || d > diaDe(anterior)) anterior = l;
    } else if (!posterior || d < diaDe(posterior)) {
      posterior = l;
    }
  }
  return anterior ?? posterior;
}
