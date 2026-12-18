create or replace function public.update_order(p_order uuid, p_items jsonb)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_client public.clients;
  v_item public.order_items;
  v_p public.products;
  v_old jsonb;
  v_done numeric;
  v_total numeric;
  v_delta numeric;
  v_was numeric;
  r record;
begin
  if v_uid is null or not public.has_role(v_uid, 'rahbar') then
    raise exception 'Buyurtmani faqat rahbar tahrirlaydi';
  end if;
  select * into v_order from public.orders where id = p_order for update;
  if not found then
    raise exception 'Buyurtma topilmadi';
  end if;
  select * into v_client from public.clients where id = v_order.client_id for update;
  if not found then
    raise exception 'Do''kon topilmadi';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Buyurtmada kamida bitta tovar qolishi kerak';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where (e->>'item_id' is null) = (e->>'product_id' is null)
       or e->>'qty' is null or (e->>'qty')::numeric = 'NaN'::numeric
       or not ((e->>'qty')::numeric > 0 and (e->>'qty')::numeric < 1e12)
  ) then
    raise exception 'Tovar miqdori noto''g''ri';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where e->>'price' is null or (e->>'price')::numeric = 'NaN'::numeric
       or not ((e->>'price')::numeric > 0 and (e->>'price')::numeric < 1e15)
  ) then
    raise exception 'Narx noto''g''ri';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e where e->>'item_id' is not null
    group by e->>'item_id' having count(*) > 1
  ) then
    raise exception 'Tovar ikki marta kiritilgan';
  end if;

  select coalesce(jsonb_object_agg(s.product_id, s.q), '{}'::jsonb) into v_old
  from (
    select product_id, sum(qty) as q from public.order_items
    where order_id = p_order and product_id is not null group by 1
  ) s;

  -- Lines left out of the new list are removed.
  for v_item in
    select * from public.order_items oi
    where oi.order_id = p_order
      and not exists (
        select 1 from jsonb_array_elements(p_items) e where (e->>'item_id')::uuid = oi.id
      )
    order by oi.id
  loop
    if exists (select 1 from public.return_items where order_item_id = v_item.id) then
      raise exception '"%" bo''yicha vozvrat bor, uni olib tashlab bo''lmaydi', v_item.name;
    end if;
    delete from public.order_items where id = v_item.id;
  end loop;

  for r in
    select (e->>'item_id')::uuid as iid, (e->>'qty')::numeric as qty, (e->>'price')::numeric as price
    from jsonb_array_elements(p_items) e where e->>'item_id' is not null order by 1
  loop
    select * into v_item from public.order_items where id = r.iid and order_id = p_order for update;
    if not found then
      raise exception 'Tovar bu buyurtmada topilmadi';
    end if;
    select coalesce(sum(qty), 0) into v_done from public.return_items where order_item_id = r.iid;
    if r.qty < v_done then
      raise exception '"%" bo''yicha % % qaytarilgan, miqdor bundan kam bo''lmasligi kerak', v_item.name, v_done, v_item.unit;
    end if;
    if v_done > 0 and r.price <> v_item.price then
      raise exception '"%" bo''yicha vozvrat bor, narxini o''zgartirib bo''lmaydi', v_item.name;
    end if;
    update public.order_items set qty = r.qty, price = r.price where id = r.iid;
  end loop;

  for r in
    select (e->>'product_id')::uuid as pid, (e->>'qty')::numeric as qty, (e->>'price')::numeric as price
    from jsonb_array_elements(p_items) e where e->>'item_id' is null
  loop
    select * into v_p from public.products where id = r.pid;
    if not found then
      raise exception 'Tovar topilmadi';
    end if;
    insert into public.order_items (order_id, product_id, name, unit, qty, price)
    values (p_order, v_p.id, v_p.name, v_p.unit, r.qty, r.price);
  end loop;

  -- Warehouse: a delivered order moves stock by the difference; an undelivered one only has to fit.
  for r in
    select pid, sum(q) as qty from (
      select product_id as pid, qty as q from public.order_items
      where order_id = p_order and product_id is not null
      union all
      select k::uuid, 0 from jsonb_object_keys(v_old) k
    ) s group by 1 order by 1
  loop
    v_was := coalesce((v_old->>(r.pid::text))::numeric, 0);
    v_delta := r.qty - v_was;
    if v_delta = 0 then
      continue;
    end if;
    select * into v_p from public.products where id = r.pid for update;
    if not found then
      continue;
    end if;
    if v_order.stock_deducted then
      if v_delta > v_p.stock then
        raise exception '"%" omborda yetarli emas (qoldiq: % %)', v_p.name, v_p.stock, v_p.unit;
      end if;
      update public.products set stock = stock - v_delta where id = v_p.id;
    elsif v_delta > 0 and r.qty > v_p.stock then
      raise exception '"%" omborda yetarli emas (qoldiq: % %)', v_p.name, v_p.stock, v_p.unit;
    end if;
  end loop;

  select sum(qty * price) into v_total from public.order_items where order_id = p_order;
  if v_total < v_order.paid then
    raise exception 'Jami summa to''langan summadan kam bo''lmasligi kerak';
  end if;
  v_delta := v_total - v_order.total;
  if v_client.debt + v_delta < 0 then
    raise exception 'Do''kon qarzi manfiy bo''lib qoladi';
  end if;
  update public.clients set debt = debt + v_delta where id = v_client.id;
  update public.orders set total = v_total where id = p_order;
end;
$function$;

revoke all on function public.update_order(uuid, jsonb) from public, anon;
grant execute on function public.update_order(uuid, jsonb) to authenticated;