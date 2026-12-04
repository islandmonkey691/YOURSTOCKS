-- YOURSTOCKS PostgreSQL/Supabase data model foundation.
create extension if not exists pgcrypto;
create table if not exists public.organizations(id uuid primary key default gen_random_uuid(),name text not null,slug text not null unique,currency text not null default 'USD',created_at timestamptz not null default now());
create table if not exists public.memberships(organization_id uuid not null references public.organizations(id) on delete cascade,user_id uuid not null references auth.users(id) on delete cascade,role text not null check(role in ('owner','admin','staff','viewer')),primary key(organization_id,user_id));
create table if not exists public.categories(id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations(id) on delete cascade,name text not null,unique(organization_id,name));
create table if not exists public.locations(id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations(id) on delete cascade,name text not null,unique(organization_id,name));
create table if not exists public.items(id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations(id) on delete cascade,category_id uuid references public.categories(id),location_id uuid references public.locations(id),sku text not null,name text not null,description text,condition text not null default 'Good',quantity integer not null default 0 check(quantity>=0),reorder_level integer not null default 0 check(reorder_level>=0),unit_cost numeric(12,2) not null default 0 check(unit_cost>=0),is_borrowable boolean not null default false,is_public boolean not null default true,created_at timestamptz not null default now(),unique(organization_id,sku));
create table if not exists public.stock_transactions(id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations(id) on delete cascade,item_id uuid not null references public.items(id),kind text not null check(kind in ('stock_in','stock_out','transfer','adjustment','return')),quantity integer not null check(quantity>0),note text,actor_id uuid references auth.users(id),created_at timestamptz not null default now());
create table if not exists public.borrow_requests(id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations(id) on delete cascade,item_id uuid not null references public.items(id),requester_name text not null,requester_email text,purpose text,status text not null default 'pending' check(status in ('pending','approved','declined','checked_out','returned')),created_at timestamptz not null default now());
create table if not exists public.audit_logs(id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations(id) on delete cascade,actor_id uuid references auth.users(id),action text not null,details jsonb not null default '{}'::jsonb,created_at timestamptz not null default now());
-- RLS is enabled as a fail-closed starting point. Add and test tenant membership policies
-- and a server-validated public QR lookup/request endpoint before enabling production API access.
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.categories enable row level security;
alter table public.locations enable row level security;
alter table public.items enable row level security;
alter table public.stock_transactions enable row level security;
alter table public.borrow_requests enable row level security;
alter table public.audit_logs enable row level security;
