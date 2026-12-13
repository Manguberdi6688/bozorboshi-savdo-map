CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('agent', 'ekspeditor', 'operator')
  )
$function$;

CREATE OR REPLACE FUNCTION public.place_order(p_client uuid, p_items jsonb, p_payments jsonb, p_agent uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_is_rahbar boolean := public.has_role(v_uid, 'rahbar');
  v_is_agent boolean := public.has_role(v_uid, 'agent');
  v_is_staff boolean := public.is_staff(v_uid);
  v_agent uuid;
  v_client public.clients;
  v_order uuid := gen_random_uuid();
  v_number bigint;
  v_total numeric := 0;
  v_naqd numeric := coalesce((p_payments->>'naqd')::numeric, 0);
  v_karta numeric := coalesce((p_payments->>'karta')::numeric, 0);
  v_bank numeric := coalesce((p_payments->>'bank')::numeric, 0);
  v_paid numeric;
  v_price numeric;
  v_p public.products;
  r record;
begin
  if v_uid is null or not (v_is_rahbar or v_is_staff) then
    raise exception 'Sizga ruxsat berilmagan';
  end if;
  if v_is_staff and not public.has_permission(v_uid, 'orders') then
    raise exception 'Buyurtma olish ruxsati yo''q';
  end if;
  if v_is_agent then
    v_agent := v_uid;
  elsif v_is_rahbar and p_agent is not null then
    if not public.has_role(p_agent, 'agent') then
      raise exception 'Agent topilmadi';
    end if;
    v_agent := p_agent;
  end if;

  select * into v_client from public.clients where id = p_client for update;
  if not found then
    raise exception 'Do''konni tanlang';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Kamida bitta tovar qo''shing';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where e->>'product_id' is null or e->>'qty' is null
       or (e->>'qty')::numeric = 'NaN'::numeric or (e->>'qty')::numeric <= 0
  ) then
    raise exception 'Tovar miqdori noto''g''ri';
  end if;
  if not (v_naqd >= 0 and v_naqd < 1e15 and v_karta >= 0 and v_karta < 1e15 and v_bank >= 0 and v_bank < 1e15) then
    raise exception 'To''lov summasi noto''g''ri';
  end if;
  v_paid := v_naqd + v_karta + v_bank;
  if v_is_staff and v_paid > 0 and not public.has_permission(v_uid, 'payments') then
    raise exception 'To''lov qabul qilish ruxsati yo''q';
  end if;

  -- Staff orders wait for the Operator; the director's own orders go straight to delivery.
  insert into public.orders (id, client_id, agent_id, created_by, delivery_status)
  values (v_order, p_client, v_agent, v_uid, case when v_is_rahbar then 'confirmed' else 'new' end)
  returning number into v_number;

  for r in
    select
      (e->>'product_id')::uuid as pid,
      sum((e->>'qty')::numeric) as qty,
      case when v_is_rahbar or (v_is_staff and public.has_permission(v_uid, 'price_edit'))
        then min(nullif(e->>'price', '')::numeric)
      end as requested_price
    from jsonb_array_elements(p_items) e
    group by 1
    order by 1
  loop
    select * into v_p from public.products where id = r.pid for update;
    if not found then
      raise exception 'Tovar topilmadi';
    end if;
    if r.qty > v_p.stock then
      raise exception '"%" omborda yetarli emas (qoldiq: % %)', v_p.name, v_p.stock, v_p.unit;
    end if;
    v_price := coalesce(r.requested_price, v_p.sale_price);
    if not (v_price > 0 and v_price < 1e15) then
      raise exception 'Narx noto''g''ri';
    end if;
    insert into public.order_items (order_id, product_id, name, unit, qty, price)
    values (v_order, v_p.id, v_p.name, v_p.unit, r.qty, v_price);
    v_total := v_total + r.qty * v_price;
  end loop;

  if v_paid > v_total then
    raise exception 'To''langan summa buyurtma summasidan oshmasligi kerak';
  end if;

  update public.orders
  set total = v_total, paid = v_paid, paid_naqd = v_naqd, paid_karta = v_karta, paid_bank = v_bank
  where id = v_order;
  update public.clients set debt = debt + (v_total - v_paid) where id = p_client;

  insert into public.cash_ops (type, amount, note, created_by, account)
  select 'kirim', a.amount, format('Buyurtma №%s — %s', v_number, v_client.name), v_uid, a.account
  from (values ('naqd', v_naqd), ('karta', v_karta), ('bank', v_bank)) as a(account, amount)
  where a.amount > 0;

  if v_agent is not null then
    insert into public.visits (agent_id, client_id, result) values (v_agent, p_client, 'Buyurtma olindi');
  end if;
  if v_is_agent then
    update public.profiles set last_seen = now() where id = v_uid;
  end if;
  return v_order;
end;
$function$;

CREATE OR REPLACE FUNCTION public.deliver_order(p_order uuid)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.collect_delivery_payment(p_order uuid, p_naqd numeric, p_karta numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  update public.clients set debt = debt - v_sum where id = v_client.id;
  insert into public.cash_ops (type, amount, note, created_by, account)
  select 'kirim', a.amount, format('Yetkazib berish to''lovi — buyurtma №%s — %s', v_order.number, v_client.name), v_uid, a.account
  from (values ('naqd', p_naqd), ('karta', p_karta)) as a(account, amount)
  where a.amount > 0;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_user_role(p_user uuid, p_role app_role)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.has_role(auth.uid(), 'rahbar') then
    raise exception 'Sizga ruxsat berilmagan';
  end if;
  if p_user = auth.uid() then
    raise exception 'O''z rolingizni o''zgartira olmaysiz';
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'Foydalanuvchi topilmadi';
  end if;
  if p_role is null then
    delete from public.user_roles where user_id = p_user;
  else
    insert into public.user_roles (user_id, role) values (p_user, p_role)
    on conflict (user_id) do update set role = excluded.role;
    -- A new Ekspeditor starts with delivery, payments and map only; the director switches on the rest.
    if p_role = 'ekspeditor' then
      update public.profiles
      set permissions = '{"delivery": true, "payments": true, "routes": true, "orders": false, "add_shop": false, "stock": false, "debts": false, "price_edit": false, "reports": false, "accounting": false}'::jsonb
      where id = p_user;
    end if;
    -- A new Operator starts with order confirmation, stock and dispatch only.
    if p_role = 'operator' then
      update public.profiles
      set permissions = '{"confirm_orders": true, "stock": true, "dispatch": true, "delivery": false, "payments": false, "routes": false, "orders": false, "add_shop": false, "debts": false, "price_edit": false, "reports": false, "accounting": false}'::jsonb
      where id = p_user;
    end if;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.list_clients()
 RETURNS SETOF clients
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT c.id, c.name, c.owner, c.address, c.phone,
    CASE WHEN public.has_role((select auth.uid()),'rahbar') OR (public.is_staff((select auth.uid())) AND (public.has_permission((select auth.uid()),'debts') OR public.has_permission((select auth.uid()),'payments'))) THEN c.debt ELSE 0::numeric END,
    c.lat, c.lng, c.created_at, c.region
  FROM public.clients c
  WHERE public.has_role((select auth.uid()),'rahbar') OR public.is_staff((select auth.uid()))
  ORDER BY c.created_at DESC, c.name
$function$;

ALTER TABLE public.orders DROP CONSTRAINT orders_delivery_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_delivery_status_check CHECK (delivery_status IN ('new', 'confirmed', 'delivered'));

-- Operator: confirms a waiting order and releases it to the delivery queue in one step.
CREATE OR REPLACE FUNCTION public.confirm_order(p_order uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_status text;
begin
  if v_uid is null or not (
    public.has_role(v_uid, 'rahbar')
    or (public.has_role(v_uid, 'operator') and public.has_permission(v_uid, 'confirm_orders') and public.has_permission(v_uid, 'dispatch'))
  ) then
    raise exception 'Buyurtmani tasdiqlash ruxsati yo''q';
  end if;
  select delivery_status into v_status from public.orders where id = p_order for update;
  if not found then
    raise exception 'Buyurtma topilmadi';
  end if;
  if v_status <> 'new' then
    raise exception 'Buyurtma allaqachon tasdiqlangan';
  end if;
  update public.orders set delivery_status = 'confirmed' where id = p_order;
end;
$function$;
REVOKE EXECUTE ON FUNCTION public.confirm_order(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.confirm_order(uuid) TO authenticated, service_role;

-- Names only, so the Operator can group orders by agent without reading staff profiles.
CREATE OR REPLACE FUNCTION public.list_agent_names()
 RETURNS TABLE(id uuid, name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT p.id, coalesce(nullif(p.name, ''), nullif(p.login, ''), 'Agent')
  FROM public.profiles p
  JOIN public.user_roles r ON r.user_id = p.id AND r.role = 'agent'
  WHERE public.has_role((select auth.uid()), 'rahbar')
     OR (public.has_role((select auth.uid()), 'operator') AND public.has_permission((select auth.uid()), 'confirm_orders'))
$function$;
REVOKE EXECUTE ON FUNCTION public.list_agent_names() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.list_agent_names() TO authenticated, service_role;

DROP POLICY "Staff read products" ON public.products;
CREATE POLICY "Staff read products" ON public.products FOR SELECT TO authenticated USING (
  (SELECT public.has_role((SELECT auth.uid()), 'rahbar'))
  OR (SELECT public.has_role((SELECT auth.uid()), 'agent'))
  OR ((SELECT public.is_staff((SELECT auth.uid()))) AND ((SELECT public.has_permission((SELECT auth.uid()), 'orders')) OR (SELECT public.has_permission((SELECT auth.uid()), 'stock'))))
);

DROP POLICY "Rahbar and Ekspeditor read orders, permitted agent own" ON public.orders;
CREATE POLICY "Rahbar, Ekspeditor and Operator read orders, permitted agent own" ON public.orders FOR SELECT TO authenticated USING (
  public.has_role((SELECT auth.uid()), 'rahbar')
  OR public.has_role((SELECT auth.uid()), 'ekspeditor')
  OR (public.has_role((SELECT auth.uid()), 'operator') AND (SELECT public.has_permission((SELECT auth.uid()), 'confirm_orders')))
  OR ((agent_id = (SELECT auth.uid()) OR (created_by = (SELECT auth.uid()) AND public.has_role((SELECT auth.uid()), 'operator')))
      AND ((SELECT public.has_permission((SELECT auth.uid()), 'orders')) OR (SELECT public.has_permission((SELECT auth.uid()), 'reports'))))
);
