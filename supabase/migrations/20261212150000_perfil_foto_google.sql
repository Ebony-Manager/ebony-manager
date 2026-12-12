-- La foto de Google no llegaba al perfil de los usuarios invitados: el perfil se crea al invitar
-- (todavía sin datos de Google) y, al entrar después con Google, solo se copiaba la hora de entrada.
-- Ahora, en cada entrada, también se copia la foto (avatar_url o picture). Y se rellenan los de hoy.

create or replace function private.sync_profile_last_sign_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
     set last_sign_in_at = new.last_sign_in_at,
         avatar_url = coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', avatar_url)
   where id = new.id;
  return new;
end;
$$;

revoke all on function private.sync_profile_last_sign_in() from public;
grant execute on function private.sync_profile_last_sign_in() to supabase_auth_admin;

update public.profiles p
   set avatar_url = coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture')
  from auth.users u
 where u.id = p.id
   and p.avatar_url is null
   and coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture') is not null;
