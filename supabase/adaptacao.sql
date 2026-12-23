-- =====================================================================
-- Brasa Burger — ADAPTAÇÃO do Supabase EXISTENTE (script aditivo e seguro)
-- =====================================================================
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar mais de uma vez: tudo usa IF NOT EXISTS / verificações.
--
-- O que este script FAZ:
--   1. Adiciona colunas OPCIONAIS em `products` (estoque, custo, promo…).
--   2. Cria as tabelas que faltam: profiles, addresses, coupons,
--      delivery_zones e store_settings.
--   3. Liga o RLS (segurança por linha) com leitura pública do cardápio
--      e das configurações, cliente vendo só os próprios dados e admin
--      (profiles.role = 'admin') controlando tudo.
--   4. Coloca `orders` no Realtime (painel/cozinha recebem pedido na hora).
--
-- O que este script NÃO faz:
--   - NÃO apaga, renomeia nem altera colunas/tabelas existentes
--     (categories, products e orders continuam exatamente como estão,
--     com os dados atuais: Risoles, Batata Frita etc.).
--   - NÃO mexe nas colunas nem nas políticas de `orders` (a estrutura
--     atual dela é preservada; escrita de pedidos entra numa fase
--     seguinte, com login).
--
-- NÃO rode o antigo `schema.sql`: ele foi feito para um banco vazio e
-- conflita com as tabelas que já existem neste projeto. Use este arquivo.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1) Colunas opcionais em `products` (nada existente é alterado)
--    stock nasce 50 para os produtos atuais não travarem a venda;
--    ajuste depois pelo painel/SQL conforme o estoque real.
-- ---------------------------------------------------------------------
alter table public.products add column if not exists stock int not null default 50;
alter table public.products add column if not exists min_stock int not null default 5;
alter table public.products add column if not exists cost numeric(10,2) not null default 0;
alter table public.products add column if not exists promo_price numeric(10,2);
alter table public.products add column if not exists badges text[] not null default '{}';
alter table public.products add column if not exists featured boolean not null default false;
alter table public.products add column if not exists kcal int;
alter table public.products add column if not exists prep_minutes int;

-- ---------------------------------------------------------------------
-- 2) Tabelas que faltam
-- ---------------------------------------------------------------------

-- Perfis de clientes/lojista, ligados ao Supabase Auth (login Google
-- entra por aqui). role 'admin' = lojista; todo mundo nasce 'customer'.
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

-- Endereços salvos do cliente (cadastro completo / checkout em 1 toque).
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
  zone_id uuid,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- Cupons de desconto do cardápio.
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  type text not null default 'percent' check (type in ('percent','fixed')),
  value numeric(10,2) not null default 0,
  min_order numeric(10,2) not null default 0,
  expires_at date,
  active boolean not null default true,
  usage_limit int,
  used_count int not null default 0,
  created_at timestamptz not null default now()
);

-- Zonas/bairros de entrega com taxa e prazo.
create table if not exists public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  fee numeric(10,2) not null default 0,
  min_order numeric(10,2) not null default 0,
  eta text not null default '40-55 min',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Configurações da loja em uma única linha (id = 1), conteúdo em JSON
-- no mesmo formato do Settings do site (horários, Pix, WhatsApp…).
create table if not exists public.store_settings (
  id int primary key check (id = 1),
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
insert into public.store_settings (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 3) Helper: o usuário logado é admin?
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- ---------------------------------------------------------------------
-- 4) RLS ligado + políticas
--    Leitura pública: cardápio (categories/products), zonas, cupons
--    ativos e configurações — é o que a loja aberta precisa mostrar.
--    Escrita: só admin. Cliente: só o próprio perfil/endereços.
-- ---------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.profiles enable row level security;
alter table public.addresses enable row level security;
alter table public.coupons enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.store_settings enable row level security;

-- Cria a política só se ainda não existir uma com esse nome na tabela
-- (não substitui políticas que o projeto já tenha).
do $$
declare
  p record;
begin
  for p in
    select * from (values
      -- Cardápio existente: leitura pública + escrita do admin
      ('categories', 'brasa leitura publica', 'select', 'true', null),
      ('categories', 'brasa admin escreve', 'all', 'public.is_admin()', 'public.is_admin()'),
      ('products', 'brasa leitura publica', 'select', 'true', null),
      ('products', 'brasa admin escreve', 'all', 'public.is_admin()', 'public.is_admin()'),
      -- Configuração/zonas: leitura pública + escrita do admin
      ('delivery_zones', 'brasa leitura publica', 'select', 'true', null),
      ('delivery_zones', 'brasa admin escreve', 'all', 'public.is_admin()', 'public.is_admin()'),
      ('store_settings', 'brasa leitura publica', 'select', 'true', null),
      ('store_settings', 'brasa admin escreve', 'all', 'public.is_admin()', 'public.is_admin()'),
      -- Cupons: visitante só enxerga cupom ativo; admin controla
      ('coupons', 'brasa leitura cupons ativos', 'select', 'active = true or public.is_admin()', null),
      ('coupons', 'brasa admin escreve', 'all', 'public.is_admin()', 'public.is_admin()')
    ) as t(tbl, pol, cmd, using_expr, check_expr)
  loop
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = p.tbl and policyname = p.pol
    ) then
      execute format(
        'create policy %I on public.%I for %s using (%s)%s',
        p.pol, p.tbl, p.cmd, p.using_expr,
        case when p.check_expr is null then ''
             else format(' with check (%s)', p.check_expr) end
      );
    end if;
  end loop;
end $$;

-- Perfil: cada cliente vê/edita só o próprio; admin vê todos.
-- O WITH CHECK impede o cliente de se promover a admin sozinho:
-- só nasce/atualiza como 'customer', a menos que já seja admin.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'profiles' and policyname = 'brasa perfil proprio') then
    create policy "brasa perfil proprio" on public.profiles
      for all
      using (id = auth.uid() or public.is_admin())
      with check (
        (id = auth.uid() and role = 'customer') or public.is_admin()
      );
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'addresses' and policyname = 'brasa enderecos proprios') then
    create policy "brasa enderecos proprios" on public.addresses
      for all
      using (profile_id = auth.uid() or public.is_admin())
      with check (profile_id = auth.uid() or public.is_admin());
  end if;
end $$;

-- Permissões de acesso via API (o RLS acima continua decidindo as linhas).
grant select on public.categories, public.products, public.delivery_zones,
  public.store_settings, public.coupons to anon, authenticated;
grant insert, update, delete on public.categories, public.products,
  public.delivery_zones, public.store_settings, public.coupons to authenticated;
grant select, insert, update, delete on public.profiles, public.addresses
  to authenticated;

-- ---------------------------------------------------------------------
-- 5) Realtime em `orders` (só adiciona à publicação se ainda não estiver)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public' and tablename = 'orders'
     ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 6) DEPOIS de logar uma vez no site (Supabase Auth), promova sua conta
--    a admin rodando UMA vez, trocando pelo seu e-mail:
--
--    update public.profiles set role = 'admin'
--    where email = 'seu-email@exemplo.com';
-- ---------------------------------------------------------------------
