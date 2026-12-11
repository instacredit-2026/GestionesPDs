/**
 * Prefijo del sitio. En GitHub Pages el sitio vive en /GestionesPDs (variable NEXT_PUBLIC_BASE_PATH);
 * en local queda vacío. Next lo aplica solo a <Link> y router; las imágenes de public/ lo necesitan a mano.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** Ruta de un archivo de public/ con el prefijo del sitio, p. ej. asset('/marca/logo.png'). */
export const asset = (ruta: string) => `${BASE_PATH}${ruta}`;
