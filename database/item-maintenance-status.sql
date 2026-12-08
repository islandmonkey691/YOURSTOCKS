-- YOURSTOCKS item maintenance / technical repair status
-- Public QR pages can display the maintenance hold, while existing product RLS
-- policies continue to restrict updates to authorized department managers.
alter table public.inventory_products
  add column if not exists maintenance_status text not null default 'Normal';

alter table public.inventory_products
  add column if not exists maintenance_note text not null default '';

alter table public.inventory_products
  add column if not exists maintenance_updated_at timestamptz;

update public.inventory_products
set maintenance_status = 'Normal'
where maintenance_status is null;
