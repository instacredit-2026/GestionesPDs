-- MOB de una cosecha: listado propio (otras columnas, Llave = credito) y sus gestiones.
-- Se cargan con `npm run cargar:mob` ("Carga MOB.cmd"), que cada vez borra todo lo MOB y carga lo nuevo.
-- No comparte tablas con PD: limpiar MOB no toca los datos de PD.
-- Idempotente: se puede volver a correr.

begin;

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

commit;
