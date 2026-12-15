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

  -- Staff orders, and orders the director saves for an agent, wait for the Operator;
  -- only the director's agentless (office) orders go straight to delivery.
  insert into public.orders (id, client_id, agent_id, created_by, delivery_status)
  values (v_order, p_client, v_agent, v_uid, case when v_is_rahbar and v_agent is null then 'confirmed' else 'new' end)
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