# Gestiones PD – sitio web

Muestra en la web el "Resumen de cuentas" que antes generaba en Excel el proyecto `proyecto-GestionesPDs`
(Python). Los datos se guardan en **Supabase** y el sitio es **Next.js + TypeScript** exportado como sitio
estático: no hay backend propio.

```
INPUT/ (archivos que usted deja)  ──npm run cargar──►  Supabase  ◄──lee──  sitio (Next.js estático)
```

## Primera vez

1. **Node.js 20 o más reciente** y luego `npm install`.
2. **Crear el proyecto en Supabase** (supabase.com → New project).
3. En Supabase → **SQL Editor**, pegar y ejecutar `supabase/schema.sql` (crea las tablas `cargas`,
   `cuentas` y `gestiones` y las reglas de seguridad).
4. Copiar `.env.example` a `.env` y completar con los datos de Supabase → Project Settings → API:
   - `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` (las usa el sitio).
   - `SUPABASE_SERVICE_ROLE_KEY` (solo la usa el script de carga; **nunca** la publique ni la ponga en
     una variable `NEXT_PUBLIC_`).

## Uso diario

1. Dejar los archivos nuevos en:
   - `INPUT/Listado de cuentas en PD/Listado de cuentas en PD AAAA-MM-DD.xlsx`
   - `INPUT/GestionesMacroConsolidado/GestionMacroConsolidado_DDMMAAAAhhmmss.txt`
     (también acepta `GestionesMacroPTY_DDMMAAAAhhmmss.txt`)
2. `npm run cargar` → sube los archivos que aún no están en Supabase.
   - `npm run cargar -- --validar` solo revisa los archivos, sin subir nada.
   - `npm run cargar -- --forzar` vuelve a subir todo (reemplaza, no duplica).
3. `npm run dev` y abrir http://localhost:3000

## El sitio

| Página | Contenido |
|---|---|
| Resumen | Indicadores principales y las secciones del Excel (cobertura, gestiones por cuenta, pagos, corte y correo, promesas en rango, vencidas VCD/VOC) |
| Cuentas | Detalle por cuenta con las columnas calculadas, filtros, búsqueda y exportación a CSV |
| Gestiones | Gestiones del archivo de corte; al hacer clic en una Llave se ve el historial de esa cuenta |

- Se elige el **listado** (fecha) y el **archivo de gestiones**: por defecto, el último del mismo día; si
  no hay, el más reciente anterior, con un aviso.
- Los **parámetros** (fecha límite de corte, rango de promesas, umbral de pagos, patrón de correo) se
  editan en pantalla y todo se recalcula al instante, como las celdas `PARAM_*` del Excel. El rango de
  promesas empieza por defecto en la fecha del listado ("hoy" para el archivo del día).
- Las reglas de cálculo son las de `COLUMNAS_CALCULADAS.md` del proyecto Python
  (`src/lib/calculos.ts`, `src/lib/resumen.ts`).

## Comprobar los cálculos

`npm run verificar -- --cuentas "Listado de cuentas en PD 2026-11-26.xlsx" --gestiones GestionMacroConsolidado_26112026110607.txt --fecha-promesa 2026-11-26`

Calcula el resumen con los archivos locales (sin Supabase). Se comprobó que las 29 cifras del resumen
coinciden con el proyecto Python en las 9 fechas de INPUT.

## Publicar

`npm run build` genera la carpeta `out/` (HTML/JS estático) que se puede subir a cualquier hosting estático.

## Login y usuarios

El sitio pide correo y contraseña (Supabase Auth). Sin sesión, RLS no deja leer ninguna tabla: la clave
`anon` del JavaScript sola no da acceso a los datos.

- **Aplicar la seguridad** (una vez): en Supabase → SQL Editor, ejecutar
  `supabase/migrations/20261211010000_lectura_solo_autenticados.sql` (o volver a correr `schema.sql`).
- **Cerrar el registro público:** Authentication → Sign In / Providers → desactivar
  *Allow new users to sign up* (el proveedor Email queda activo).
- **Crear un usuario:** Authentication → Users → *Add user* → *Create new user*, con correo y contraseña y
  marcando *Auto Confirm User*. Opcional: en el usuario, *User Metadata* `{"nombre": "Ana Pérez"}` para
  que el header muestre el nombre en vez del correo.
- **Quitar el acceso:** borrar el usuario (o bloquearlo) en Authentication → Users.

## Estructura

```
supabase/schema.sql     tablas, índices y seguridad (RLS)
scripts/cargar.ts       INPUT → Supabase
scripts/verificar.ts    resumen en consola con los archivos locales
scripts/archivos.ts     lectura de archivos (cp850, NUL, .xlsx)
src/lib/                lectura, fechas, cálculos y resumen (TypeScript puro)
src/app/                páginas (Resumen, Cuentas, Gestiones)
src/components/         layout, selectores, parámetros, tablas y gráfico
src/styles/             sistema de diseño Instacredit (tokens, base, layout, componentes) + extra.css
```
