-- Esquema de Gestiones PD en Supabase (Postgres).
-- Ejecútelo una vez en Supabase → SQL Editor. Es idempotente: se puede volver a correr.
--
-- cargas     : un registro por archivo de INPUT subido (listado de cuentas o gestiones).
-- cuentas    : filas del "Listado de cuentas en PD AAAA-MM-DD.xlsx" (INPUT A).
-- gestiones  : filas del "GestionMacroConsolidado_DDMMAAAAhhmmss.txt" (INPUT B), en el orden del archivo.
--
-- Las columnas calculadas (Cantidad_Gestiones, Fecha_Gestion, etc.) NO se guardan: el sitio las calcula
-- en el navegador con los parámetros que elija el usuario, igual que las fórmulas del Excel.

create table if not exists public.cargas (
  id             bigint generated always as identity primary key,
  tipo           text        not null check (tipo in ('cuentas', 'gestiones')),
  archivo        text        not null unique,
  fecha_archivo  timestamp   not null,          -- fecha (y hora) que trae el nombre del archivo
  filas          integer     not null default 0,
  cargado_en     timestamptz not null default now()
);

create table if not exists public.cuentas (
  carga_id               bigint  not null references public.cargas (id) on delete cascade,
  fila                   integer not null,      -- posición en el Excel (las Llaves pueden repetirse)
  fecha_listado          date    not null,
  llave                  text    not null,      -- normalizada: sin espacios y en mayúsculas ('' si venía vacía)
  cosecha                date,
  canal                  text,
  modalidad_resumen      text,
  nombre_mod             text,
  clasificacion_credito  text,
  pagare                 numeric,               -- "$ Pagaré"
  cuota                  numeric,               -- "$ Cuota"
  rango_edades           text,
  asesor                 text,
  correo                 text,
  celular                text,
  pd                     text,
  forma_pago             text,
  primera_cuota          date,                  -- fecha de corte
  lugar_trabajo          text,
  capacidad_descuento    text,
  monto_disponible       numeric,
  identificacion         text,
  comentario             text,
  pagos                  numeric,               -- 1.0 = 100 %
  fecha_promesa          date,                  -- 1990-01-01 (relleno) se guarda como NULL
  estatus_promesa        text    not null default '',
  primary key (carga_id, fila)
);

create table if not exists public.gestiones (
  carga_id                   bigint  not null references public.cargas (id) on delete cascade,
  orden                      integer not null,  -- orden original del archivo (Fecha_Gestion = primera gestión)
  fecha_corte                timestamp not null,
  indice                     text,
  credito                    text,
  llave                      text    not null,  -- Credito sin "_", sin espacios y en mayúsculas
  nit_cliente                text,
  nombre_cliente             text,
  saldo_credito              numeric,
  codigo_accion              text,
  codigo_resultado           text,
  usuario_registro           text,
  fecha_actividad            date,
  fecha_promesa              date,
  monto_promesa              numeric,
  supervisor_gestion         text,
  fecha_completa             timestamp,         -- segunda "Fecha Actividad" del archivo (fecha y hora)
  comentarios                text    not null default '',
  razon_mora                 text,
  causa_no_pago              text,
  estatus_promesa            text,
  se_envio_correo_explicito  text,              -- columna "¿Se envió correo?" si el archivo la trae
  dia_gestion                date    not null,  -- "Fecha Actividad" (o la fecha del archivo si viene vacía): filtro del sitio
  primary key (carga_id, orden)
);

-- Bases creadas antes de 2026-12-14: ver supabase/migrations/20261214000000_dia_gestion.sql
alter table public.gestiones add column if not exists dia_gestion date;

create index if not exists cuentas_fecha_listado_idx  on public.cuentas (fecha_listado);
create index if not exists cuentas_llave_idx          on public.cuentas (llave);
create index if not exists cuentas_carga_llave_idx    on public.cuentas (carga_id, llave);
create index if not exists gestiones_llave_idx        on public.gestiones (llave);
create index if not exists gestiones_dia_gestion_idx  on public.gestiones (dia_gestion, fecha_corte, carga_id, orden);
create index if not exists cargas_tipo_fecha_idx      on public.cargas (tipo, fecha_archivo desc);

-- Días con gestiones cargadas (selector de fecha del sitio). security_invoker: respeta el RLS de gestiones.
create or replace view public.dias_gestion with (security_invoker = true) as
  select dia_gestion as dia, count(*)::integer as gestiones
    from public.gestiones
   group by dia_gestion;

-- ───────────── Seguridad (RLS) ─────────────
-- Solo los usuarios con sesión (Supabase Auth, rol "authenticated") pueden LEER; "anon" no tiene acceso.
-- Los usuarios se crean a mano en Supabase → Authentication → Users.
-- Nadie puede escribir desde el sitio; el script `npm run cargar` usa la service_role key (ignora RLS).

alter table public.cargas    enable row level security;
alter table public.cuentas   enable row level security;
alter table public.gestiones enable row level security;

drop policy if exists "lectura cargas"    on public.cargas;
drop policy if exists "lectura cuentas"   on public.cuentas;
drop policy if exists "lectura gestiones" on public.gestiones;

create policy "lectura cargas"    on public.cargas    for select to authenticated using (true);
create policy "lectura cuentas"   on public.cuentas   for select to authenticated using (true);
create policy "lectura gestiones" on public.gestiones for select to authenticated using (true);

revoke all on public.cargas, public.cuentas, public.gestiones from anon;
grant select on public.cargas, public.cuentas, public.gestiones to authenticated;
revoke insert, update, delete, truncate on public.cargas, public.cuentas, public.gestiones from authenticated;
revoke all on public.dias_gestion from anon;
grant select on public.dias_gestion to authenticated;

-- ───────────── MOB de una cosecha (npm run cargar:mob) ─────────────
-- Listado propio (Llave = credito) y sus gestiones; no comparte tablas con PD.

create table if not exists public.mob_cargas (
  id             bigint generated always as identity primary key,
  tipo           text        not null check (tipo in ('cuentas', 'gestiones')),
  mob            text        not null,          -- etiqueta del nombre del archivo: "MOB2"
  archivo        text        not null unique,
  fecha_archivo  timestamp   not null,          -- fecha (y hora) que trae el nombre del archivo
  filas          integer     not null default 0,
  filas_archivo  integer     not null default 0, -- filas del archivo antes de filtrar (gestiones)
  cargado_en     timestamptz not null default now()
);

create table if not exists public.mob_cuentas (
  carga_id           bigint  not null references public.mob_cargas (id) on delete cascade,
  fila               integer not null,          -- posición en el Excel
  llave              text    not null,          -- credito normalizado (sin "_" ni espacios, mayúsculas)
  cosecha            date,
  nit                text,
  num_solicitud      text,
  credito            text,
  primera_cuota      date,
  monto_pagare       numeric,
  mob                numeric,
  dia                numeric,
  f_reporte          date,
  pais               text,
  monto_colocado     numeric,
  cliente            text,
  cedula             text,
  tipo_credito       text,
  suc_origen         text,
  score              numeric,
  fecha_aprobado     timestamp,
  fecha_formalizado  timestamp,
  categorizacion     text,
  modalidad          text,
  fecha_promesa      date,                      -- 1990-01-01 (relleno) se guarda como NULL
  pagos              numeric,                   -- 1.0 = 100 %
  cuota              numeric,
  pago               numeric,
  diff               numeric,
  primary key (carga_id, fila)
);

-- Mismas columnas que public.gestiones: solo las gestiones de créditos del listado MOB.
create table if not exists public.mob_gestiones (
  carga_id                   bigint  not null references public.mob_cargas (id) on delete cascade,
  orden                      integer not null,  -- posición en el archivo original
  fecha_corte                timestamp not null,
  indice                     text,
  credito                    text,
  llave                      text    not null,
  nit_cliente                text,
  nombre_cliente             text,
  saldo_credito              numeric,
  codigo_accion              text,
  codigo_resultado           text,
  usuario_registro           text,
  fecha_actividad            date,
  fecha_promesa              date,
  monto_promesa              numeric,
  supervisor_gestion         text,
  fecha_completa             timestamp,
  comentarios                text    not null default '',
  razon_mora                 text,
  causa_no_pago              text,
  estatus_promesa            text,
  se_envio_correo_explicito  text,
  dia_gestion                date    not null,
  primary key (carga_id, orden)
);

create index if not exists mob_cuentas_llave_idx       on public.mob_cuentas (llave);
create index if not exists mob_gestiones_llave_idx     on public.mob_gestiones (llave);
create index if not exists mob_gestiones_dia_idx       on public.mob_gestiones (dia_gestion);

-- Seguridad: igual que PD. Solo usuarios con sesión leen; nadie escribe desde el sitio.
alter table public.mob_cargas    enable row level security;
alter table public.mob_cuentas   enable row level security;
alter table public.mob_gestiones enable row level security;

drop policy if exists "lectura mob_cargas"    on public.mob_cargas;
drop policy if exists "lectura mob_cuentas"   on public.mob_cuentas;
drop policy if exists "lectura mob_gestiones" on public.mob_gestiones;

create policy "lectura mob_cargas"    on public.mob_cargas    for select to authenticated using (true);
create policy "lectura mob_cuentas"   on public.mob_cuentas   for select to authenticated using (true);
create policy "lectura mob_gestiones" on public.mob_gestiones for select to authenticated using (true);

revoke all on public.mob_cargas, public.mob_cuentas, public.mob_gestiones from anon;
grant select on public.mob_cargas, public.mob_cuentas, public.mob_gestiones to authenticated;
revoke insert, update, delete, truncate on public.mob_cargas, public.mob_cuentas, public.mob_gestiones from authenticated;

-- ───────────── Llamada de bienvenida (migración 20261216000000_bienvenida.sql) ─────────────
create table if not exists public.bienvenida_resumen (
  id                 bigint generated always as identity primary key,
  archivo_bitacora   text        not null,
  archivo_llamadas   text        not null,
  formalizado_desde  date,
  formalizado_hasta  date,
  datos              jsonb       not null,   -- ResumenBienvenida (src/lib/bienvenida.ts)
  cargado_en         timestamptz not null default now()
);

-- Seguridad: igual que PD y MOB. Solo usuarios con sesión leen; nadie escribe desde el sitio.
alter table public.bienvenida_resumen enable row level security;
drop policy if exists "lectura bienvenida_resumen" on public.bienvenida_resumen;
create policy "lectura bienvenida_resumen" on public.bienvenida_resumen for select to authenticated using (true);

revoke all on public.bienvenida_resumen from anon;
grant select on public.bienvenida_resumen to authenticated;
revoke insert, update, delete, truncate on public.bienvenida_resumen from authenticated;
