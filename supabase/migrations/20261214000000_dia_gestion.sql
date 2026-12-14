-- Cargas acumuladas por día: cada gestión guarda su "fecha de gestión" para poder filtrar por ella.
--   dia_gestion = "Fecha Actividad" de la gestión; si viene vacía, la fecha del nombre del archivo.
-- dias_gestion: los días que tienen gestiones cargadas (para el selector de fecha del sitio).
-- Idempotente: se puede volver a correr.

begin;

alter table public.gestiones add column if not exists dia_gestion date;
update public.gestiones
   set dia_gestion = coalesce(fecha_actividad, fecha_corte::date)
 where dia_gestion is null;
alter table public.gestiones alter column dia_gestion set not null;

create index if not exists gestiones_dia_gestion_idx on public.gestiones (dia_gestion, fecha_corte, carga_id, orden);
create index if not exists cuentas_carga_llave_idx   on public.cuentas (carga_id, llave);

-- security_invoker: la vista respeta el RLS de "gestiones" (solo usuarios con sesión).
create or replace view public.dias_gestion with (security_invoker = true) as
  select dia_gestion as dia, count(*)::integer as gestiones
    from public.gestiones
   group by dia_gestion;

revoke all on public.dias_gestion from anon;
grant select on public.dias_gestion to authenticated;

commit;
