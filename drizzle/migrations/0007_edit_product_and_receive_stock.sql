create or replace function public.update_product(p_id uuid, p_name text, p_unit text, p_cost numeric, p_sale numeric, p_stock numeric)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.has_role(auth.uid(), 'rahbar') then
    raise exception 'Sizga ruxsat berilmagan';
  end if;
  if coalesce(btrim(p_name), '') = '' then
    raise exception 'Tovar nomini kiriting';
  end if;
  if p_sale is null or not (p_sale > 0 and p_sale < 1e15) then
    raise exception 'Sotish narxini kiriting';
  end if;
  if p_cost is null or p_stock is null or not (p_cost >= 0 and p_cost < 1e15) or not (p_stock >= 0 and p_stock < 1e15) then
    raise exception 'Qiymatlar noto''g''ri';
  end if;
  update public.products
  set name = left(btrim(p_name), 120),
      unit = left(coalesce(nullif(btrim(p_unit), ''), 'dona'), 20),
      sale_price = p_sale,
      stock = p_stock
  where id = p_id;
  if not found then
    raise exception 'Tovar topilmadi';
  end if;
  insert into public.product_costs (product_id, cost_price) values (p_id, p_cost)
  on conflict (product_id) do update set cost_price = excluded.cost_price;
end;
$function$;

create or replace function public.receive_stock(p_id uuid, p_qty numeric)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.has_role(auth.uid(), 'rahbar') then
    raise exception 'Sizga ruxsat berilmagan';
  end if;
  if p_qty is null or not (p_qty > 0 and p_qty < 1e15) then
    raise exception 'Kelgan miqdorni kiriting';
  end if;
  update public.products set stock = stock + p_qty where id = p_id;
  if not found then
    raise exception 'Tovar topilmadi';
  end if;
end;
$function$;

revoke all on function public.update_product(uuid, text, text, numeric, numeric, numeric) from public, anon;
revoke all on function public.receive_stock(uuid, numeric) from public, anon;
grant execute on function public.update_product(uuid, text, text, numeric, numeric, numeric) to authenticated;
grant execute on function public.receive_stock(uuid, numeric) to authenticated;