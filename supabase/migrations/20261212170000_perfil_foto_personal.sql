-- Carlos (12 dic): la foto de un usuario es la de su ficha en Personal (o Contratistas), nunca la de Google.
-- Se deshace lo de 20261212150000 (copiar la foto de Google al entrar), se borran las fotos de Google guardadas
-- y cada usuario puede ver la foto de SU ficha enlazada (para el círculo de su perfil), aunque no tenga el módulo.

create or replace function private.sync_profile_last_sign_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set last_sign_in_at = new.last_sign_in_at where id = new.id;
  return new;
end;
$$;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role    text;
  v_modules text[];
  v_name    text;
begin
  select role, modules, private.allowed_full_name(first_name, last_name)
    into v_role, v_modules, v_name
  from public.allowed_emails
  where lower(email) = lower(new.email);

  if v_role is null then
    raise exception 'ACCESO_NO_AUTORIZADO: % no esta en la lista de correos autorizados', new.email
      using errcode = 'check_violation';
  end if;

  insert into public.profiles (id, email, full_name, avatar_url, role, modules, last_sign_in_at)
  values (
    new.id,
    new.email,
    coalesce(v_name, new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    null,
    v_role,
    coalesce(v_modules, '{}'),
    new.last_sign_in_at
  )
  on conflict (id) do update
    set email      = excluded.email,
        full_name  = coalesce(excluded.full_name, public.profiles.full_name),
        updated_at = now();

  return new;
end;
$$;

create or replace function private.sync_profile_from_allowed_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if tg_op = 'DELETE' then
    delete from public.profiles where lower(email) = lower(old.email);
    return old;
  end if;

  if tg_op = 'UPDATE' and lower(new.email) is distinct from lower(old.email) then
    raise exception 'No se puede cambiar el correo de un usuario: quítalo e invítalo de nuevo';
  end if;

  v_name := private.allowed_full_name(new.first_name, new.last_name);

  update public.profiles
     set role = new.role,
         modules = new.modules,
         full_name = coalesce(v_name, full_name)
   where lower(email) = lower(new.email);

  if not found then
    insert into public.profiles (id, email, full_name, avatar_url, role, modules, last_sign_in_at)
    select u.id,
           u.email,
           coalesce(v_name, u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
           null,
           new.role,
           new.modules,
           u.last_sign_in_at
      from auth.users u
     where lower(u.email) = lower(new.email)
    on conflict (id) do update
      set role = excluded.role, modules = excluded.modules, full_name = excluded.full_name;
  end if;

  return new;
end;
$$;

update public.profiles set avatar_url = null where avatar_url is not null;

-- La foto de la ficha enlazada al usuario que pregunta: bucket y ruta.
create or replace function public.my_staff_photo()
returns table (bucket text, path text)
language sql stable security definer set search_path = ''
as $$
  select case when e.photo_path is not null then 'employee-photos' else 'contractor-photos' end,
         coalesce(e.photo_path, c.photo_path)
    from public.allowed_emails a
    left join public.payroll_employees e on e.id = a.employee_id
    left join public.contractors c on c.id = a.contractor_id
   where lower(a.email) = lower(auth.email())
     and coalesce(e.photo_path, c.photo_path) is not null
$$;
revoke all on function public.my_staff_photo() from public, anon;
grant execute on function public.my_staff_photo() to authenticated;

-- Y poder bajarla (por /api/foto con su sesión), aunque no tenga Planilla ni Contratistas.
create policy "staff_photos_own_read" on storage.objects for select to authenticated
  using (bucket_id in ('employee-photos', 'contractor-photos')
         and exists (select 1 from public.my_staff_photo() m where m.bucket = bucket_id and m.path = name));
