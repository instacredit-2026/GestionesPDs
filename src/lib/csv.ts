/**
 * Exportación a CSV estándar: separador "," y decimal "." (como lo abre Excel con configuración es-MX / en-US).
 * Con ";" y decimal "," Excel solo partía las columnas en la coma decimal del primer monto.
 */

function celdaCsv(v: unknown): string {
  if (v === null || v === undefined) return '';
  const t = typeof v === 'boolean' ? (v ? 'VERDADERO' : 'FALSO') : String(v);
  return /[,;"\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
}

/** Descarga las filas como CSV (UTF-8 con BOM para que Excel respete las tildes). */
export function descargarCsv<T>(columnas: [string, (fila: T) => unknown][], filas: T[], nombre: string): void {
  const lineas = [
    columnas.map(([c]) => celdaCsv(c)).join(','),
    ...filas.map((f) => columnas.map(([, valor]) => celdaCsv(valor(f))).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(a.href);
}
