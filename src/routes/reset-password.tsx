import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field, TextInput } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/reset-password")({
  head: () => pageHead("Yangi parol", "SavdoPro hisobi uchun yangi parol o'rnatish."),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  // "checking" until the link in the address bar has been turned into a session.
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const fromLink = window.location.hash.includes("type=recovery");
    void supabase.auth.getSession().then(({ data }) => {
      setState(data.session ? "ready" : "invalid");
    });
    // The recovery event can land after the first session read.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === "PASSWORD_RECOVERY" || (fromLink && event === "SIGNED_IN"))) setState("ready");
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit() {
    if (password.length < 8) {
      toast.error("Parol kamida 8 ta belgidan iborat bo'lsin");
      return;
    }
    if (password !== again) {
      toast.error("Parollar bir xil emas");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        toast.error(
          error.code === "weak_password"
            ? "Parol juda oddiy. Kamida 8 ta belgi, harf va raqam aralash bo'lsin."
            : error.code === "same_password"
              ? "Yangi parol eskisidan farq qilishi kerak"
              : "Parol o'zgartirilmadi. Havolani qayta so'rab ko'ring.",
        );
        return;
      }
      toast.success("Parol yangilandi");
      await navigate({ to: "/", replace: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-3xl border bg-card p-6 shadow-card">
        <h1 className="text-xl font-extrabold tracking-tight">Yangi parol</h1>
        {state === "checking" ? (
          <p className="mt-2 text-sm text-muted-foreground">Havola tekshirilmoqda…</p>
        ) : state === "invalid" ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              Havola eskirgan yoki noto'g'ri. Kirish sahifasidan parolni tiklashni qayta so'rang.
            </p>
            <Button asChild className="mt-5 h-12 w-full rounded-xl text-base font-semibold">
              <Link to="/auth">Kirish sahifasiga</Link>
            </Button>
          </>
        ) : (
          <form
            className="mt-5 space-y-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) void submit();
            }}
          >
            <Field label="Yangi parol">
              <TextInput
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Kamida 8 ta belgi"
              />
            </Field>
            <Field label="Parolni takrorlang">
              <TextInput type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
            </Field>
            <Button type="submit" disabled={busy} className="h-12 w-full rounded-xl text-base font-semibold">
              {busy ? "Kuting…" : "Parolni saqlash"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
