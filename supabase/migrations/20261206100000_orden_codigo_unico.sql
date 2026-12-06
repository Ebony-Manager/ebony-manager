-- Código único de la orden de producción para toda la empresa (OP-0001), además del «Orden 1, 2…» de cada
-- proyecto: para hablar de una orden en Compras, Almacén y Taller sin decir el proyecto (Carlos, 6 dic).
create sequence if not exists public.production_order_code_seq;
alter table public.production_orders add column if not exists code text;

-- Las que ya existen, en el orden en que se crearon.
with ordered as (
  select id, row_number() over (order by created_at, id) as n from public.production_orders where code is null
)
update public.production_orders o set code = 'OP-' || lpad(ordered.n::text, 4, '0') from ordered where o.id = ordered.id;
select setval('public.production_order_code_seq', greatest((select count(*) from public.production_orders), 1), (select count(*) from public.production_orders) > 0);

create or replace function private.production_order_code()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.code is null then
    new.code := 'OP-' || lpad(nextval('public.production_order_code_seq')::text, 4, '0');
  end if;
  return new;
end; $$;
drop trigger if exists production_orders_code on public.production_orders;
create trigger production_orders_code before insert on public.production_orders
  for each row execute function private.production_order_code();

alter table public.production_orders alter column code set not null;
create unique index if not exists production_orders_code_key on public.production_orders (code);

-- Con 3 dígitos (OP-001); después de 999 sigue OP-1000 (sin cortar el número). Carlos, 6 dic.
create or replace function private.production_order_code()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_n bigint;
begin
  if new.code is null then
    v_n := nextval('public.production_order_code_seq');
    new.code := 'OP-' || case when v_n < 1000 then lpad(v_n::text, 3, '0') else v_n::text end;
  end if;
  return new;
end; $$;
update public.production_orders set code = 'OP-' || lpad(substring(code from 4)::int::text, 3, '0')
 where code ~ '^OP-0[0-9]{3}$';
