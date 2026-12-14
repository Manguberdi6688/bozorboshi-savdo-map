alter table public.orders
  add column if not exists expeditor_id uuid,
  add column if not exists confirmed_at timestamptz,
  add column if not exists confirmed_by uuid;
create index if not exists orders_expeditor_id_idx on public.orders (expeditor_id);

create or replace function public.list_expeditors()
returns table(id uuid, name text)
language sql stable security definer set search_path to 'public'
as $$
  select p.id, coalesce(nullif(p.name, ''), nullif(p.login, ''), 'Ekspeditor')
  from public.profiles p
  join public.user_roles r on r.user_id = p.id and r.role = 'ekspeditor'
  where public.has_role((select auth.uid()), 'rahbar')
     or (public.has_role((select auth.uid()), 'operator') and public.has_permission((select auth.uid()), 'confirm_orders'))
  order by 2
$$;
revoke all on function public.list_expeditors() from public, anon;
grant execute on function public.list_expeditors() to authenticated;

drop function if exists public.confirm_order(uuid);
create function public.confirm_order(p_order uuid, p_expeditor uuid default null, p_items jsonb default null)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_client public.clients;
  v_item public.order_items;
  v_p public.products;
  v_total numeric;
  v_delta numeric;
  r record;
begin
  if v_uid is null or not (
    public.has_role(v_uid, 'rahbar')
    or (public.has_role(v_uid, 'operator') and public.has_permission(v_uid, 'confirm_orders') and public.has_permission(v_uid, 'dispatch'))
  ) then
    raise exception 'Buyurtmani tasdiqlash ruxsati yo''q';
  end if;
  select * into v_order from public.orders where id = p_order for update;
  if not found then
    raise exception 'Buyurtma topilmadi';
  end if;
  if v_order.delivery_status <> 'new' then
    raise exception 'Buyurtma allaqachon tasdiqlangan';
  end if;
  if p_expeditor is null then
    if exists (select 1 from public.user_roles where role = 'ekspeditor') then
      raise exception 'Ekspeditorni tanlang';
    end if;
  elsif not public.has_role(p_expeditor, 'ekspeditor') then
    raise exception 'Ekspeditor topilmadi';
  end if;

  if p_items is not null and jsonb_typeof(p_items) = 'array' and jsonb_array_length(p_items) > 0 then
    if exists (
      select 1 from jsonb_array_elements(p_items) e
      where e->>'item_id' is null or e->>'qty' is null
         or (e->>'qty')::numeric = 'NaN'::numeric or (e->>'qty')::numeric < 0 or (e->>'qty')::numeric >= 1e12
    ) then
      raise exception 'Tovar miqdori noto''g''ri';
    end if;
    select * into v_client from public.clients where id = v_order.client_id for update;
    if not found then
      raise exception 'Do''kon topilmadi';
    end if;
    for r in
      select (e->>'item_id')::uuid as iid, max((e->>'qty')::numeric) as qty
      from jsonb_array_elements(p_items) e group by 1 order by 1
    loop
      select * into v_item from public.order_items where id = r.iid and order_id = p_order for update;
      if not found then
        raise exception 'Tovar bu buyurtmada topilmadi';
      end if;
      if r.qty = 0 then
        delete from public.order_items where id = r.iid;
      else
        update public.order_items set qty = r.qty where id = r.iid;
      end if;
    end loop;
    if not exists (select 1 from public.order_items where order_id = p_order) then
      raise exception 'Buyurtmada kamida bitta tovar qolishi kerak';
    end if;
    for r in
      select product_id, sum(qty) as qty from public.order_items
      where order_id = p_order and product_id is not null group by 1 order by 1
    loop
      select * into v_p from public.products where id = r.product_id for update;
      if found and r.qty > v_p.stock then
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
  end if;

  update public.orders
  set delivery_status = 'confirmed', expeditor_id = p_expeditor, confirmed_at = now(), confirmed_by = v_uid
  where id = p_order;
end;
$$;
revoke all on function public.confirm_order(uuid, uuid, jsonb) from public, anon;
grant execute on function public.confirm_order(uuid, uuid, jsonb) to authenticated;

drop policy if exists "Rahbar, Ekspeditor and Operator read orders, permitted agent ow" on public.orders;
create policy "Rahbar, assigned Ekspeditor, Operator and own staff read orders" on public.orders
for select to authenticated using (
  has_role((select auth.uid()), 'rahbar')
  or (has_role((select auth.uid()), 'ekspeditor') and delivery_status <> 'new'
      and (expeditor_id is null or expeditor_id = (select auth.uid())))
  or (has_role((select auth.uid()), 'operator') and (select has_permission((select auth.uid()), 'confirm_orders')))
  or ((agent_id = (select auth.uid()) or created_by = (select auth.uid()))
      and ((select has_permission((select auth.uid()), 'orders')) or (select has_permission((select auth.uid()), 'reports'))))
);

create or replace function public.deliver_order(p_order uuid)
returns timestamp with time zone
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_product public.products;
  v_delivered timestamp with time zone;
  r record;
begin
  if v_uid is null or not (public.has_role(v_uid, 'rahbar') or (public.has_role(v_uid, 'ekspeditor') and public.has_permission(v_uid, 'delivery'))) then
    raise exception 'Yetkazib berish ruxsati yo''q';
  end if;
  select * into v_order from public.orders where id = p_order for update;
  if not found then
    raise exception 'Buyurtma topilmadi';
  end if;
  if v_order.expeditor_id is not null and v_order.expeditor_id <> v_uid and not public.has_role(v_uid, 'rahbar') then
    raise exception 'Bu buyurtma boshqa ekspeditorga biriktirilgan';
  end if;
  if v_order.delivery_status = 'delivered' then
    return v_order.delivered_at;
  end if;
  if v_order.delivery_status <> 'confirmed' then
    raise exception 'Buyurtma hali tasdiqlanmagan';
  end if;

  if not v_order.stock_deducted then
    for r in
      select product_id, sum(qty) as qty
      from public.order_items
      where order_id = p_order
      group by product_id
      order by product_id
    loop
      select * into v_product from public.products where id = r.product_id for update;
      if not found then
        raise exception 'Tovar topilmadi';
      end if;
      if r.qty > v_product.stock then
        raise exception '"%" omborda yetarli emas (qoldiq: % %)', v_product.name, v_product.stock, v_product.unit;
      end if;
      update public.products set stock = stock - r.qty where id = v_product.id;
    end loop;
  end if;

  update public.orders
  set delivery_status = 'delivered', delivered_at = now(), delivered_by = v_uid, stock_deducted = true
  where id = p_order
  returning delivered_at into v_delivered;
  return v_delivered;
end;
$$;

create or replace function public.collect_delivery_payment(p_order uuid, p_naqd numeric, p_karta numeric)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_client public.clients;
  v_sum numeric;
  v_rest numeric;
begin
  if v_uid is null or not (public.has_role(v_uid, 'rahbar') or (public.has_role(v_uid, 'ekspeditor') and public.has_permission(v_uid, 'payments'))) then
    raise exception 'Yetkazib berish to''lovini qabul qilish ruxsati yo''q';
  end if;
  if not (p_naqd >= 0 and p_naqd < 1e15 and p_karta >= 0 and p_karta < 1e15) then
    raise exception 'To''lov summasi noto''g''ri';
  end if;
  v_sum := p_naqd + p_karta;
  if v_sum <= 0 then
    raise exception 'To''lov summasini kiriting';
  end if;

  select * into v_order from public.orders where id = p_order for update;
  if not found then
    raise exception 'Buyurtma topilmadi';
  end if;
  if v_order.expeditor_id is not null and v_order.expeditor_id <> v_uid and not public.has_role(v_uid, 'rahbar') then
    raise exception 'Bu buyurtma boshqa ekspeditorga biriktirilgan';
  end if;
  if v_order.delivery_status = 'new' then
    raise exception 'Buyurtma hali tasdiqlanmagan';
  end if;
  v_rest := v_order.total - v_order.paid;
  if v_sum > v_rest then
    raise exception 'To''lov buyurtmaning qolgan summasidan oshmasligi kerak';
  end if;
  select * into v_client from public.clients where id = v_order.client_id for update;
  if not found then
    raise exception 'Do''kon topilmadi';
  end if;
  if v_sum > v_client.debt then
    raise exception 'To''lov do''kon qarzidan oshmasligi kerak';
  end if;

  update public.orders
  set paid = paid + v_sum, paid_naqd = paid_naqd + p_naqd, paid_karta = paid_karta + p_karta
  where id = p_order;
  update public.clients set debt = debt + 0 - v_sum where id = v_client.id;
  insert into public.cash_ops (type, amount, note, created_by, account)
  select 'kirim', a.amount, format('Yetkazib berish to''lovi — buyurtma №%s — %s', v_order.number, v_client.name), v_uid, a.account
  from (values ('naqd', p_naqd), ('karta', p_karta)) as a(account, amount)
  where a.amount > 0;
end;
$$;