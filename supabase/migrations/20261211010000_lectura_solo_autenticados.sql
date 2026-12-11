-- Login: desde ahora solo los usuarios autenticados (Supabase Auth) pueden leer los datos.
-- El rol "anon" (clave pública del sitio, sin sesión) pierde todo acceso.
-- Los usuarios se crean a mano en Supabase → Authentication → Users (no hay registro público).
-- Idempotente: se puede volver a correr.

begin;

drop policy if exists "lectura cargas"    on public.cargas;
drop policy if exists "lectura cuentas"   on public.cuentas;
drop policy if exists "lectura gestiones" on public.gestiones;

create policy "lectura cargas"    on public.cargas    for select to authenticated using (true);
create policy "lectura cuentas"   on public.cuentas   for select to authenticated using (true);
create policy "lectura gestiones" on public.gestiones for select to authenticated using (true);

revoke all on public.cargas, public.cuentas, public.gestiones from anon;
grant select on public.cargas, public.cuentas, public.gestiones to authenticated;
revoke insert, update, delete, truncate on public.cargas, public.cuentas, public.gestiones from authenticated;

commit;
