CREATE OR REPLACE FUNCTION public.cash_balances_at(p_until timestamptz)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN
    public.has_role(auth.uid(), 'rahbar')
    OR (public.is_staff(auth.uid()) AND public.has_permission(auth.uid(), 'accounting'))
  THEN (
    SELECT jsonb_build_object(
      'naqd', coalesce(sum(CASE WHEN type = 'kirim' THEN amount ELSE -amount END) FILTER (WHERE account = 'naqd'), 0),
      'karta', coalesce(sum(CASE WHEN type = 'kirim' THEN amount ELSE -amount END) FILTER (WHERE account = 'karta'), 0),
      'bank', coalesce(sum(CASE WHEN type = 'kirim' THEN amount ELSE -amount END) FILTER (WHERE account = 'bank'), 0)
    ) FROM public.cash_ops WHERE created_at < p_until
  ) ELSE jsonb_build_object('naqd', 0, 'karta', 0, 'bank', 0) END
$function$;
REVOKE EXECUTE ON FUNCTION public.cash_balances_at(timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.cash_balances_at(timestamptz) TO authenticated, service_role;