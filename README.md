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

- `INPUT/Listado de cuentas en PD/<subcarpeta>/Listado de cuentas en PD AAAA-MM-DD.xlsx`
- `INPUT/GestionesMacroConsolidado/<subcarpeta>/GestionMacroConsolidado_DDMMAAAAhhmmss.txt`
  (también acepta `GestionesMacroPTY_DDMMAAAAhhmmss.txt`)

Los listados (`INPUT/Listado de cuentas en PD/`) y las gestiones (`INPUT/GestionesMacroConsolidado/`) se separan en
tres subcarpetas cada uno:

| Listados | Gestiones | Quién las lee |
|---|---|---|
| `Listado de cuentas PD Actual` | `Gestiones PD Actual` | Carga incremental |
| `Listado de cuentas PD cierre anterior` | `Gestiones PD cierre anterior` | Carga con limpieza |
| `Listado de cuentas MOB` | `Gestiones MOB` | Carga MOB (archivos `MOB …`) |

Un archivo suelto fuera de su subcarpeta no se lee; la carga lo avisa.

Hay dos formas de cargar (doble clic en el archivo `.cmd` de la carpeta del proyecto, o por consola):

| Ejecutable | Comando | Qué hace |
|---|---|---|
| **Carga con limpieza.cmd** | `npm run cargar:limpiar` | **Borra todo** lo cargado en Supabase y sube el archivo con la fecha **más antigua** de cada tipo de las subcarpetas **cierre anterior**. Si falta el listado o las gestiones, no borra nada. Muestra qué va a cargar y pide escribir `SI` antes de borrar. Es la primera carga. |
| **Carga incremental.cmd** | `npm run cargar` | Sube los archivos de las subcarpetas **PD Actual** con fecha **más reciente** que el último ya cargado de su tipo (si hay varios pendientes, todos, del más antiguo al más nuevo). **No borra** lo ya cargado; los archivos con fecha anterior se ignoran. |

- Cada tipo (listado de cuentas y gestiones) se elige por separado, por la **fecha del nombre** del archivo.
- **Filtro por listado:** de cada archivo de gestiones solo se suben las gestiones de cuentas que están en el
  *Listado de cuentas en PD*; las demás se descartan para no ocupar espacio en Supabase. Cada gestión se compara
  con el listado de su día de gestión (*Fecha Actividad*): el del mismo día; si no hay, el más reciente anterior;
  si tampoco, el más cercano posterior (`src/lib/listados.ts`). Por eso los listados se cargan antes que las
  gestiones y, sin ningún listado (ni en INPUT ni en Supabase), no se suben gestiones.
- En Supabase queda a lo sumo **un archivo de cada tipo por día**: si llega otro del mismo tipo y día, reemplaza
  al anterior de ese día (gana el de hora más reciente en el nombre).
- `npm run cargar -- --validar` solo revisa los archivos de PD Actual, sin subir nada (`npm run cargar:limpiar -- --validar`, los del cierre anterior).
- `npm run cargar -- --forzar` además vuelve a subir el último archivo ya cargado de cada tipo (reemplaza, no duplica).
- `npm run cargar -- "Listado de cuentas en PD 2026-12-11.xlsx"` sube solo los archivos nombrados.

Luego `npm run dev` y abrir http://localhost:3000

## MOB de una cosecha

Carga aparte de PD, con sus propias tablas (`mob_cargas`, `mob_cuentas`, `mob_gestiones`). Los archivos van en
INPUT, con el nombre empezando por `MOB` (si trae número, `MOB2 …`, el número no se tiene en cuenta):

- `INPUT/Listado de cuentas en PD/Listado de cuentas MOB/MOB Listados de cuentas AAAA-MM-DD.xlsx` (columnas: cosecha, nit,
  num_solicitud, credito, …; la **Llave es la columna `credito`**)
- `INPUT/GestionesMacroConsolidado/Gestiones MOB/MOB GestionMacroConsolidado_DDMMAAAAhhmmss.txt` (mismo formato que las
  gestiones de PD, pero con mucho más historial)

**Carga MOB.cmd** (`npm run cargar:mob`) borra todo lo MOB de Supabase y carga lo de INPUT; no toca los datos de
PD. Toma el listado y el archivo de gestiones más recientes, y de las gestiones
solo sube las de créditos del listado (las demás se descartan). Primero lee y filtra todo; solo si no hay
errores borra y carga. `npm run cargar:mob -- --validar` solo muestra lo que cargaría.

La carga de PD ignora los archivos que empiezan con `MOB`.

**En el sitio**, los botones *Cuentas en PD* / *MOB de cosecha* (arriba del filtro de fecha) cambian la cartera de
las tres pestañas (Resumen, Cuentas, Gestiones). En MOB:

- Los cálculos son los de `proyecto-Gestiones-Cosecha` (`src/lib/mob-calculos.ts`): **Fecha_Gestion = la gestión
  más reciente** de la cuenta, **Estado_Pago** = Cumple / Pago parcial / Sin pago según el umbral, y promesas
  (con / sin). El resumen tiene las mismas secciones que la hoja Resumen de ese Excel.
- **Sin filtro de fecha:** se usan todas las gestiones del MOB juntas, como el Excel.
- No hay parámetros editables.

`npm run verificar:mob -- --excel "<ruta del Resumen de cuentas … MOB ….xlsx>"` calcula el resumen MOB con los
archivos de INPUT y lo compara cuenta por cuenta con el Excel de cosecha (se comprobó: 33 de 33 iguales).

## Llamada de bienvenida

Cruza la **Bitácora de cuentas formalizadas** del mes con las **Gestiones de llamadas** de bienvenida, por número de
solicitud. Los archivos van en `INPUT/Llamada Bienvenida/` (ignorados por git) y se usa el más reciente de cada uno:

- `Bitacoras Formalizada AAAA-MM-DD-AAAA-MM-DD.xlsx` (Fecha_Formalizado, # de solicitud, Suc_Origen, Medio_Captacion,
  Categorizacion, Monto_Colocado, …)
- `Gestiones LLamadas AAAA-MM-DD_AAAA-MM-DD.csv` (separado por `;`: NUMERO DE SOLICITUD, ESTATUS DE LLAMADA,
  Hora Intento, …; una fila por intento)

**Carga Bienvenida.cmd** (`npm run cargar:bienvenida`) calcula todo **en este equipo** y sube a Supabase solo el
resumen (tabla `bienvenida_resumen`: cantidades y montos agrupados, sin nombres, cédulas, teléfonos ni números de
solicitud). Reemplaza el resumen anterior. `npm run cargar:bienvenida -- --validar` solo lo muestra en consola.

En el sitio, el botón *Llamada de bienvenida* muestra en Resumen: formalizadas vs solicitudes con llamada, cobertura
(total y hasta el **corte**: última fecha de formalización con alguna cuenta llamada; las posteriores aún no tocaba
llamarlas), contactadas (algún intento distinto de NO CONTESTA), resultado de las llamadas y monto colocado por
sucursal, medio de captación, categorización y fecha. Cuentas y Gestiones no tienen detalle para esta cartera.

## El sitio

| Página | Contenido |
|---|---|
| Resumen | Indicadores principales y las secciones del Excel (cobertura, gestiones por PD, pagos, corte y correo, promesas en rango, vencidas VCD/VOC) |
| Cuentas | Detalle por cuenta con las columnas calculadas, filtros, búsqueda y exportación a CSV |
| Gestiones | Gestiones de la fecha elegida; al hacer clic en una Llave se ve su historial **de todos los días cargados** |

- Filtro **Fecha de gestión**: se elige un día y se usan las gestiones cuya *Fecha Actividad* es ese día
  (columna `dia_gestion`; si la Fecha Actividad viene vacía, la fecha del nombre del archivo) y el listado de
  cuentas de ese día (si no hay, el más cercano con la misma regla de la carga, con un aviso).
- Los **parámetros** (fecha límite de corte y rango de promesas) se
  editan en pantalla y todo se recalcula al instante, como las celdas `PARAM_*` del Excel. El rango de
  promesas empieza por defecto en la fecha de gestión elegida.
- El **umbral de pagos** (100 %) y el **patrón de correo** no se muestran ni se editan en el sitio: están fijos
  en `PARAMETROS_DEFECTO` (`src/lib/calculos.ts`).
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
