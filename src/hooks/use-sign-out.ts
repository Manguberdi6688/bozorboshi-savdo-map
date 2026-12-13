import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export function useSignOut() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await qc.cancelQueries(); // stop in-flight reads before the session goes away
    qc.clear(); // drop the cached team data
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  };
}
