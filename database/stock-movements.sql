-- YOURSTOCKS: atomic stock-in / stock-out movements
create table if not exists public.inventory_stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.inventory_products(id) on delete restrict,
  department_id uuid not null references public.inventory_departments(id) on delete restrict,
  movement_type text not null check (movement_type in ('stock_in','stock_out')),
  quantity integer not null check (quantity > 0),
  reference_note text not null default '',
  performed_by uuid not null references auth.users(id),
  performed_by_email text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists inventory_stock_movements_created_idx
  on public.inventory_stock_movements (department_id, created_at desc);
alter table public.inventory_stock_movements enable row level security;
drop policy if exists inventory_stock_movements_read on public.inventory_stock_movements;
create policy inventory_stock_movements_read on public.inventory_stock_movements
for select to authenticated
using (private.is_inventory_system_admin() or private.can_manage_inventory_department(department_id));
grant select, insert on public.inventory_stock_movements to authenticated;
drop policy if exists inventory_stock_movements_insert on public.inventory_stock_movements;
create policy inventory_stock_movements_insert on public.inventory_stock_movements
for insert to authenticated
with check (
  performed_by = auth.uid()
  and (private.is_inventory_system_admin() or private.can_manage_inventory_department(department_id))
);
create or replace function public.record_inventory_stock_movement(
  p_product_id uuid,
  p_movement_type text,
  p_quantity integer,
  p_reference_note text default ''
) returns public.inventory_stock_movements
language plpgsql
set search_path = public
as $$
declare
  v_profile public.inventory_profiles%rowtype;
  v_product public.inventory_products%rowtype;
  v_movement public.inventory_stock_movements%rowtype;
begin
  select * into v_profile from public.inventory_profiles
    where user_id = auth.uid();
  if not found or v_profile.role not in ('system_admin','department_admin') then
    raise exception 'You do not have permission to record stock movements.';
  end if;
  if p_movement_type not in ('stock_in','stock_out') then
    raise exception 'Choose Stock In or Stock Out.';
  end if;
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Quantity must be at least 1.';
  end if;
  select * into v_product from public.inventory_products
    where id = p_product_id for update;
  if not found then raise exception 'Inventory item not found.'; end if;
  if v_profile.role = 'department_admin' and v_profile.department_id <> v_product.department_id then
    raise exception 'You can only change stock in your own department.';
  end if;
  if p_movement_type = 'stock_out' and v_product.quantity < p_quantity then
    raise exception 'Not enough stock available. Current quantity: %', v_product.quantity;
  end if;
  update public.inventory_products
    set quantity = case when p_movement_type = 'stock_in'
      then quantity + p_quantity else quantity - p_quantity end
    where id = p_product_id;
  insert into public.inventory_stock_movements
    (product_id, department_id, movement_type, quantity, reference_note, performed_by, performed_by_email)
  values
    (v_product.id, v_product.department_id, p_movement_type, p_quantity,
     coalesce(p_reference_note,''), auth.uid(), coalesce(auth.jwt()->>'email',''))
  returning * into v_movement;
  return v_movement;
end;
$$;
revoke all on function public.record_inventory_stock_movement(uuid,text,integer,text) from public;
grant execute on function public.record_inventory_stock_movement(uuid,text,integer,text) to authenticated;


-- Allow system administrators and the owning department administrator to remove log entries.
grant delete on public.inventory_stock_movements to authenticated;
drop policy if exists inventory_stock_movements_delete on public.inventory_stock_movements;
create policy inventory_stock_movements_delete on public.inventory_stock_movements
for delete to authenticated
using (private.is_inventory_system_admin() or private.can_manage_inventory_department(department_id));
