-- YOURSTOCKS public QR damage reporting
create table if not exists public.inventory_damage_reports (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  product_id uuid references public.inventory_products(id) on delete set null,
  sku text not null,
  item_name text not null,
  department text not null default '',
  department_id uuid,
  location text not null default '',
  reporter_name text not null,
  reporter_id text not null default '',
  contact text not null,
  issue_type text not null,
  severity text not null default 'Moderate' check (severity in ('Low','Moderate','High','Critical')),
  description text not null,
  status text not null default 'Pending' check (status in ('Pending','Under Review','Resolved','Item Unusable')),
  submitted_at timestamptz not null default now(),
  reviewed_by text,
  reviewed_at timestamptz,
  resolution_notes text not null default ''
);

create index if not exists inventory_damage_reports_department_submitted_idx
  on public.inventory_damage_reports (department_id, submitted_at desc);
create index if not exists inventory_damage_reports_product_idx
  on public.inventory_damage_reports (product_id);

alter table public.inventory_damage_reports enable row level security;
grant insert on public.inventory_damage_reports to anon, authenticated;
grant select, update on public.inventory_damage_reports to authenticated;

drop policy if exists "Public can submit damage reports for public items" on public.inventory_damage_reports;
create policy "Public can submit damage reports for public items"
on public.inventory_damage_reports for insert to anon, authenticated
with check (
  status = 'Pending'
  and length(trim(reporter_name)) > 0
  and length(trim(contact)) > 0
  and length(trim(issue_type)) > 0
  and length(trim(description)) > 0
  and product_id is not null
  and exists (
    select 1 from public.inventory_products p
    where p.id = inventory_damage_reports.product_id
      and p.public_visible = true
      and p.sku = inventory_damage_reports.sku
  )
);

drop policy if exists "Department users view own damage reports" on public.inventory_damage_reports;
create policy "Department users view own damage reports"
on public.inventory_damage_reports for select to authenticated
using (
  private.is_inventory_system_admin()
  or private.is_inventory_department_member(department_id)
);

drop policy if exists "Department admins manage own damage reports" on public.inventory_damage_reports;
create policy "Department admins manage own damage reports"
on public.inventory_damage_reports for update to authenticated
using (private.can_manage_inventory_department(department_id))
with check (private.can_manage_inventory_department(department_id));
