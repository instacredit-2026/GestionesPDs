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
   `cuentas` y `gestiones`, la vista `dias_gestion` y las reglas de seguridad). En una base ya creada, aplicar
   las migraciones nuevas con `npx supabase db push`.
4. Copiar `.env.example` a `.env` y completar con los datos de Supabase → Project Settings → API:
   - `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` (las usa el sitio).
   - `SUPABASE_SERVICE_ROLE_KEY` (solo la usa el script de carga; **nunca** la publique ni la ponga en
     una variable `NEXT_PUBLIC_`).

## Uso diario

Los datos se **acumulan por día** en Supabase. La fecha de cada archivo se toma de su nombre:

- `INPUT/Listado de cuentas en PD/Listado de cuentas en PD AAAA-MM-DD.xlsx`
- `INPUT/GestionesMacroConsolidado/GestionMacroConsolidado_DDMMAAAAhhmmss.txt`
  (también acepta `GestionesMacroPTY_DDMMAAAAhhmmss.txt`)

Hay dos formas de cargar (doble clic en el archivo `.cmd` de la carpeta del proyecto, o por consola):

| Ejecutable | Comando | Qué hace |
|---|---|---|
| **Carga con limpieza.cmd** | `npm run cargar:limpiar` | **Borra todo** lo cargado en Supabase y sube el archivo con la fecha **más antigua** de cada tipo. Muestra qué va a cargar y pide escribir `SI` antes de borrar. Es la primera carga. |
| **Carga incremental.cmd** | `npm run cargar` | Sube los archivos con fecha **más reciente** que el último ya cargado de su tipo (si hay varios pendientes, todos, del más antiguo al más nuevo). **No borra** lo ya cargado; los archivos con fecha anterior se ignoran. |

- Cada tipo (listado de cuentas y gestiones) se elige por separado, por la **fecha del nombre** del archivo.
- **Filtro por listado:** de cada archivo de gestiones solo se suben las gestiones de cuentas que están en el
  *Listado de cuentas en PD*; las demás se descartan para no ocupar espacio en Supabase. Cada gestión se compara
  con el listado de su día de gestión (*Fecha Actividad*): el del mismo día; si no hay, el más reciente anterior;
  si tampoco, el más cercano posterior (`src/lib/listados.ts`). Por eso los listados se cargan antes que las
  gestiones y, sin ningún listado (ni en INPUT ni en Supabase), no se suben gestiones.
- En Supabase queda a lo sumo **un archivo de cada tipo por día**: si llega otro del mismo tipo y día, reemplaza
  al anterior de ese día (gana el de hora más reciente en el nombre).
- `npm run cargar -- --validar` solo revisa todos los archivos de INPUT, sin subir nada.
- `npm run cargar -- --forzar` además vuelve a subir el último archivo ya cargado de cada tipo (reemplaza, no duplica).
- `npm run cargar -- "Listado de cuentas en PD 2026-12-11.xlsx"` sube solo los archivos nombrados.

Luego `npm run dev` y abrir http://localhost:3000

## El sitio

| Página | Contenido |
|---|---|
| Resumen | Indicadores principales y las secciones del Excel (cobertura, gestiones por cuenta, pagos, corte y correo, promesas en rango, vencidas VCD/VOC) |
| Cuentas | Detalle por cuenta con las columnas calculadas, filtros, búsqueda y exportación a CSV |
| Gestiones | Gestiones de la fecha elegida; al hacer clic en una Llave se ve su historial **de todos los días cargados** |

- Filtro **Fecha de gestión**: se elige un día y se usan las gestiones cuya *Fecha Actividad* es ese día
  (columna `dia_gestion`; si la Fecha Actividad viene vacía, la fecha del nombre del archivo) y el listado de
  cuentas de ese día (si no hay, el más cercano con la misma regla de la carga, con un aviso).
- Los **parámetros** (fecha límite de corte, rango de promesas, umbral de pagos, patrón de correo) se
  editan en pantalla y todo se recalcula al instante, como las celdas `PARAM_*` del Excel. El rango de
  promesas empieza por defecto en la fecha de gestión elegida.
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
