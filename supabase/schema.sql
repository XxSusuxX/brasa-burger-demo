-- ⚠️ NÃO RODE ESTE ARQUIVO no projeto atual do Gabriel.
-- Ele foi feito para um banco vazio e CONFLITA com as tabelas
-- categories/products/orders que já existem lá com dados reais.
-- Use `adaptacao.sql` (aditivo, não apaga nem renomeia nada).
--
-- Brasa Burger — schema Supabase (Fase 1: controle real da loja)
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Seguro rodar de novo: usa IF NOT EXISTS / ON CONFLICT.

create extension if not exists pgcrypto;

-- Perfis (ligados ao Supabase Auth; Google entra por aqui)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null default '',
  phone text not null default '',
  photo_url text,
  role text not null default 'customer' check (role in ('customer','admin')),
  email_verified boolean not null default false,
  phone_verified boolean not null default false,
  terms_accepted_at timestamptz,
  registration_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  label text not null default 'Casa',
  cep text not null default '',
  street text not null,
  number text not null,
  complement text not null default '',
  neighborhood text not null,
  city text not null default '',
  state text not null default '',
  reference text not null default '',
  zone_id text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id text primary key,
  name text not null,
  sort_order int not null default 0,
  active boolean not null default true
);

create table if not exists public.products (
  id text primary key,
  category_id text references public.categories(id),
  name text not null,
  description text not null default '',
  price numeric(10,2) not null,
  promo_price numeric(10,2),
  cost numeric(10,2) not null default 0,
  image_url text not null default '',
  stock int not null default 0,
  min_stock int not null default 0,
  kcal int,
  prep_minutes int,
  badges text[] not null default '{}',
  extras jsonb not null default '[]',
  doneness boolean not null default false,
  featured boolean not null default false,
  active boolean not null default true,
  sort_order int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.coupons (
  code text primary key,
  discount_percent int not null default 0,
  free_delivery boolean not null default false,
  active boolean not null default true,
  expires_at timestamptz
);

create table if not exists public.delivery_zones (
  id text primary key,
  name text not null,
  fee numeric(10,2) not null default 0,
  eta_minutes int not null default 40,
  active boolean not null default true
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  profile_id uuid references public.profiles(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  status text not null default 'novo',
  channel text not null default 'cardapio',
  origin jsonb not null default '{}',
  items jsonb not null default '[]',
  subtotal numeric(10,2) not null default 0,
  delivery_fee numeric(10,2) not null default 0,
  discount numeric(10,2) not null default 0,
  cashback_used numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  payment_method text not null default 'pix',
  change_for numeric(10,2),
  delivery_type text not null default 'entrega',
  address jsonb,
  table_number int,
  scheduled_for timestamptz,
  driver_id text,
  rating int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.store_settings (
  id int primary key check (id = 1),
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
insert into public.store_settings (id) values (1) on conflict (id) do nothing;

-- Helper: é admin?
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- RLS ligado em tudo
alter table public.profiles enable row level security;
alter table public.addresses enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.coupons enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.orders enable row level security;
alter table public.store_settings enable row level security;

-- Leitura pública do cardápio/config (loja aberta)
drop policy if exists "leitura publica" on public.categories;
create policy "leitura publica" on public.categories for select using (true);
drop policy if exists "leitura publica" on public.products;
create policy "leitura publica" on public.products for select using (true);
drop policy if exists "leitura publica" on public.delivery_zones;
create policy "leitura publica" on public.delivery_zones for select using (true);
drop policy if exists "leitura publica" on public.store_settings;
create policy "leitura publica" on public.store_settings for select using (true);

-- Admin controla cardápio/config
drop policy if exists "admin escreve" on public.categories;
create policy "admin escreve" on public.categories for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin escreve" on public.products;
create policy "admin escreve" on public.products for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin escreve" on public.coupons;
create policy "admin escreve" on public.coupons for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin escreve" on public.delivery_zones;
create policy "admin escreve" on public.delivery_zones for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin escreve" on public.store_settings;
create policy "admin escreve" on public.store_settings for all using (public.is_admin()) with check (public.is_admin());

-- Cliente só vê/edita o próprio perfil e endereços; admin vê tudo
drop policy if exists "perfil proprio" on public.profiles;
create policy "perfil proprio" on public.profiles for all
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
drop policy if exists "enderecos proprios" on public.addresses;
create policy "enderecos proprios" on public.addresses for all
  using (profile_id = auth.uid() or public.is_admin())
  with check (profile_id = auth.uid() or public.is_admin());

-- Pedidos: cliente cria e vê os dele; admin vê e atualiza todos.
-- (Pedido de visitante entra por rota de servidor com service_role.)
drop policy if exists "pedidos proprios" on public.orders;
create policy "pedidos proprios" on public.orders for select
  using (profile_id = auth.uid() or public.is_admin());
drop policy if exists "criar pedido" on public.orders;
create policy "criar pedido" on public.orders for insert
  with check (profile_id = auth.uid());
drop policy if exists "admin atualiza pedido" on public.orders;
create policy "admin atualiza pedido" on public.orders for update
  using (public.is_admin()) with check (public.is_admin());

-- Realtime para a cozinha/painel receber pedido na hora
alter publication supabase_realtime add table public.orders;
