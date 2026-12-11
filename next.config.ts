import type { NextConfig } from 'next';

// Sitio 100 % estático (sin servidor ni API routes): `npm run build` genera la carpeta out/.
// En GitHub Pages el sitio vive en /GestionesPDs: el workflow define NEXT_PUBLIC_BASE_PATH; en local queda vacío.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  basePath,
};

export default nextConfig;
