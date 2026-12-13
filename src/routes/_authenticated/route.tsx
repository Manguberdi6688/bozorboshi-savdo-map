import { createFileRoute, Outlet, redirect, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Clock, LockKeyhole } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { useSignOut } from "@/hooks/use-sign-out";
import { supabase } from "@/integrations/supabase/client";
import { hasAnyPage } from "@/lib/access";
import { dataQuery, fetchMe, useLiveUpdates } from "@/lib/store";

// Everything under this layout needs a signed-in person. The session lives in the browser,
// so the gate runs there (ssr: false); the database decides what each role may read.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) throw redirect({ to: "/auth" });
    const me = await context.queryClient.fetchQuery({
      queryKey: ["me", user.id],
      queryFn: () => fetchMe(user.id, user.email ?? ""),
      staleTime: 30_000,
    });
    return { me };
  },
  loader: async ({ context }) => {
    if (context.me.role) await context.queryClient.ensureQueryData(dataQuery);
  },
  component: SignedInLayout,
  pendingComponent: () => <Centered>Yuklanmoqda…</Centered>,
  errorComponent: LoadError,
  notFoundComponent: () => <Centered>Sahifa topilmadi</Centered>,
});

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center px-4 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

function SignedInLayout() {
  const { me } = Route.useRouteContext();
  useLiveUpdates();
  if (!me.role) return <Waiting name={me.name} />;
  if (me.role !== "rahbar" && !hasAnyPage(me)) return <NoAccess name={me.name} />;
  return (
    <AppShell me={me}>
      <Outlet />
    </AppShell>
  );
}

function Waiting({ name }: { name: string }) {
  const router = useRouter();
  const signOut = useSignOut();
  const { queryClient } = Route.useRouteContext();
  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-3xl border bg-card p-6 text-center shadow-card">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-secondary text-primary">
          <Clock className="size-7" />
        </span>
        <h1 className="mt-4 text-xl font-extrabold tracking-tight">Tasdiqlash kutilmoqda</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {name}, hisobingiz yaratildi. Rahbar sizga ruxsat bergach, ilova shu yerning o'zida ochiladi.
        </p>
        <Button
          className="mt-5 h-12 w-full rounded-xl text-base font-semibold"
          onClick={() => {
            void queryClient.invalidateQueries({ queryKey: ["me"] }).then(() => router.invalidate());
          }}
        >
          Qayta tekshirish
        </Button>
        <Button variant="ghost" className="mt-2 h-11 w-full rounded-xl" onClick={() => void signOut()}>
          Chiqish
        </Button>
      </div>
    </div>
  );
}

function NoAccess({ name }: { name: string }) {
  const signOut = useSignOut();
  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-3xl border bg-card p-6 text-center shadow-card">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-secondary text-primary">
          <LockKeyhole className="size-7" />
        </span>
        <h1 className="mt-4 text-xl font-extrabold tracking-tight">Dostup berilmagan</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {name}, rahbar hali sizga bo'limlarga ruxsat bermagan. Ruxsat berilgach, sahifani qayta oching.
        </p>
        <Button variant="ghost" className="mt-5 h-11 w-full rounded-xl" onClick={() => void signOut()}>
          Chiqish
        </Button>
      </div>
    </div>
  );
}

function LoadError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  console.error(error);
  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="max-w-sm text-center">
        <h1 className="text-xl font-semibold tracking-tight">Ma'lumotlar yuklanmadi</h1>
        <p className="mt-2 text-sm text-muted-foreground">Internet aloqasini tekshirib, qayta urinib ko'ring.</p>
        <Button
          className="mt-5 h-11 rounded-xl px-5 font-semibold"
          onClick={() => {
            void router.invalidate();
            reset();
          }}
        >
          Qayta urinish
        </Button>
      </div>
    </div>
  );
}
