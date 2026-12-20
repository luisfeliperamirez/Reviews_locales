create table if not exists public.restaurantes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  tipo_comida text not null,
  direccion text not null,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'visitado')),
  fecha_visita date,
  imagen_path text
);

create table if not exists public.resenas (
  id uuid primary key default gen_random_uuid(),
  restaurante_id uuid not null
    references public.restaurantes (id) on delete cascade,
  autor text not null,
  calificacion integer not null
    check (calificacion between 1 and 5),
  precio_aproximado numeric(12, 2) not null
    check (precio_aproximado >= 0),
  volveria boolean not null,
  platillo_favorito text,
  comentario text,
  imagen_path text,
  created_at timestamptz not null default now()
);

alter table public.resenas
  add column if not exists imagen_path text;

create index if not exists resenas_restaurante_id_created_at_idx
  on public.resenas (restaurante_id, created_at desc);

create table if not exists public.admin_account (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users (id) on delete cascade
);

alter table public.admin_account enable row level security;
alter table public.restaurantes enable row level security;
alter table public.resenas enable row level security;

revoke all on table public.restaurantes from anon;
revoke all on table public.resenas from anon;

revoke all on table public.restaurantes from authenticated;
revoke all on table public.resenas from authenticated;
revoke all on table public.admin_account from anon, authenticated;

grant usage on schema public to anon, authenticated;
grant select on table public.restaurantes to anon;
grant insert (nombre, tipo_comida, direccion, estado, imagen_path)
  on table public.restaurantes to anon;
grant update (estado, fecha_visita)
  on table public.restaurantes to anon;
grant select on table public.resenas to anon;
grant insert (
  restaurante_id,
  autor,
  calificacion,
  precio_aproximado,
  volveria,
  platillo_favorito,
  comentario,
  imagen_path
) on table public.resenas to anon;
grant select on table public.admin_account to authenticated;
grant select, insert, update, delete on table public.restaurantes to authenticated;
grant select, insert, update, delete on table public.resenas to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_account
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

drop policy if exists admin_account_select_self on public.admin_account;
create policy admin_account_select_self
  on public.admin_account for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists restaurantes_anon_select on public.restaurantes;
create policy restaurantes_anon_select
  on public.restaurantes for select to anon
  using (true);

drop policy if exists restaurantes_anon_insert on public.restaurantes;
create policy restaurantes_anon_insert
  on public.restaurantes for insert to anon
  with check (estado = 'pendiente' and fecha_visita is null);

drop policy if exists restaurantes_anon_update on public.restaurantes;
create policy restaurantes_anon_update
  on public.restaurantes for update to anon
  using (true)
  with check (estado = 'visitado' and fecha_visita is not null);

drop policy if exists restaurantes_admin_select on public.restaurantes;
create policy restaurantes_admin_select
  on public.restaurantes for select to authenticated
  using ((select public.is_admin()));

drop policy if exists restaurantes_admin_insert on public.restaurantes;
create policy restaurantes_admin_insert
  on public.restaurantes for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists restaurantes_admin_update on public.restaurantes;
create policy restaurantes_admin_update
  on public.restaurantes for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists restaurantes_admin_delete on public.restaurantes;
create policy restaurantes_admin_delete
  on public.restaurantes for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists resenas_anon_select on public.resenas;
create policy resenas_anon_select
  on public.resenas for select to anon
  using (true);

drop policy if exists resenas_anon_insert on public.resenas;
create policy resenas_anon_insert
  on public.resenas for insert to anon
  with check (true);

drop policy if exists resenas_admin_select on public.resenas;
create policy resenas_admin_select
  on public.resenas for select to authenticated
  using ((select public.is_admin()));

drop policy if exists resenas_admin_insert on public.resenas;
create policy resenas_admin_insert
  on public.resenas for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists resenas_admin_update on public.resenas;
create policy resenas_admin_update
  on public.resenas for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists resenas_admin_delete on public.resenas;
create policy resenas_admin_delete
  on public.resenas for delete to authenticated
  using ((select public.is_admin()));

notify pgrst, 'reload schema';
