-- Llamada de bienvenida: SOLO el resumen ya calculado en local (cantidades y montos agrupados).
-- Ni la bitácora de formalizadas ni las llamadas se suben: no hay datos de clientes en esta tabla.
-- Lo carga `npm run cargar:bienvenida` ("Carga Bienvenida.cmd"), que deja una sola fila (la más reciente).
-- Idempotente: se puede volver a correr.

begin;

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

commit;
