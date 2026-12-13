import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { MailCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field, PasswordInput, TextInput } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { agentEmail } from "@/lib/agent-auth";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/auth")({
  head: () => pageHead("Kirish", "SavdoPro: rahbar email bilan, agent va ekspeditor esa rahbar bergan login va parol bilan kiradi."),
  component: AuthPage,
});

type Mode = "kirish" | "royxat" | "tiklash";
type AccountTab = "rahbar" | "agent";

const ERRORS: Record<string, string> = {
  invalid_credentials: "Email yoki parol noto'g'ri",
  email_not_confirmed: "Avval emailingizga yuborilgan havola orqali hisobni tasdiqlang",
  user_already_exists: "Bu email bilan hisob allaqachon bor. Kirish bo'limidan foydalaning.",
  weak_password: "Parol juda oddiy. Kamida 8 ta belgi, harf va raqam aralash bo'lsin.",
  over_email_send_rate_limit: "Juda ko'p urinish. Bir necha daqiqadan so'ng qayta urinib ko'ring.",
  over_request_rate_limit: "Juda ko'p urinish. Bir necha daqiqadan so'ng qayta urinib ko'ring.",
  email_address_invalid: "Email manzili noto'g'ri",
  validation_failed: "Email manzili noto'g'ri",
};

export function authErrorText(error: { code?: string | undefined }): string {
  return (error.code ? ERRORS[error.code] : undefined) ?? "Xatolik yuz berdi. Qayta urinib ko'ring.";
}

function AuthPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<AccountTab>("rahbar");
  const [mode, setMode] = useState<Mode>("kirish");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<null | "tasdiq" | "tiklash">(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/", replace: true });
    });
  }, [navigate]);

  function changeTab(next: AccountTab) {
    setTab(next);
    setMode("kirish");
    setPassword("");
    setSent(null);
  }

  async function submitAgent() {
    if (!login.trim()) {
      toast.error("Loginingizni kiriting");
      return;
    }
    if (!password) {
      toast.error("Parolingizni kiriting");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: await agentEmail(login), password });
      if (error) {
        toast.error(error.code === "invalid_credentials" ? "Login yoki parol noto'g'ri" : authErrorText(error));
        return;
      }
      await navigate({ to: "/", replace: true });
    } finally {
      setBusy(false);
    }
  }

  async function submitDirector() {
    const mail = email.trim();
    if (!mail) {
      toast.error("Email manzilini kiriting");
      return;
    }
    if (mode !== "tiklash" && password.length < 8) {
      toast.error("Parol kamida 8 ta belgidan iborat bo'lsin");
      return;
    }
    if (mode === "royxat" && !name.trim()) {
      toast.error("Ism va familiyangizni kiriting");
      return;
    }

    setBusy(true);
    try {
      if (mode === "kirish") {
        const { error } = await supabase.auth.signInWithPassword({ email: mail, password });
        if (error) {
          toast.error(authErrorText(error));
          return;
        }
        await navigate({ to: "/", replace: true });
      } else if (mode === "royxat") {
        const { data, error } = await supabase.auth.signUp({
          email: mail,
          password,
          options: { emailRedirectTo: window.location.origin, data: { name: name.trim() } },
        });
        if (error) {
          toast.error(authErrorText(error));
          return;
        }
        if (data.session) await navigate({ to: "/", replace: true });
        else setSent("tasdiq");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(mail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) {
          toast.error(authErrorText(error));
          return;
        }
        setSent("tiklash");
      }
    } finally {
      setBusy(false);
    }
  }

  const title = tab === "agent" ? "Agent / Ekspeditor kirishi" : mode === "kirish" ? "Rahbar kirishi" : mode === "royxat" ? "Ro'yxatdan o'tish" : "Parolni tiklash";

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <img src="/favicon.svg" alt="" width={40} height={40} className="size-10 rounded-xl" />
          <span className="text-2xl font-extrabold tracking-tight">SavdoPro</span>
        </div>

        <div className="rounded-3xl border bg-card p-6 shadow-card">
          {sent ? (
            <div className="text-center">
              <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-secondary text-primary">
                <MailCheck className="size-7" />
              </span>
              <h1 className="mt-4 text-xl font-extrabold tracking-tight">Emailingizni tekshiring</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {sent === "tasdiq"
                  ? `${email.trim()} manziliga tasdiqlash havolasi yuborildi. Havolani ochgach, shu yerdan kiring.`
                  : `Agar ${email.trim()} bilan hisob bo'lsa, parolni tiklash havolasi yuborildi.`}
              </p>
              <Button
                className="mt-5 h-12 w-full rounded-xl text-base font-semibold"
                onClick={() => {
                  setSent(null);
                  setMode("kirish");
                  setPassword("");
                }}
              >
                Kirish sahifasiga
              </Button>
            </div>
          ) : (
            <>
              <div className="mb-5 grid grid-cols-2 rounded-xl bg-muted p-1" aria-label="Hisob turi">
                {(["rahbar", "agent"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={tab === value}
                    className={`h-10 rounded-lg px-1 text-xs font-semibold transition-colors ${tab === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
                    onClick={() => changeTab(value)}
                  >
                    {value === "rahbar" ? "Rahbar" : "Agent / Ekspeditor"}
                  </button>
                ))}
              </div>

              <h1 className="text-xl font-extrabold tracking-tight">{title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {tab === "agent"
                  ? "Rahbar bergan Login va Parolni kiriting."
                  : mode === "kirish"
                    ? "Email va parolingizni kiriting."
                    : mode === "royxat"
                      ? "Hisob yarating. Rahbar tasdiqlagach, ilovadan foydalana olasiz."
                      : "Emailingizga parolni tiklash havolasini yuboramiz."}
              </p>

              {tab === "agent" ? (
                <form
                  className="mt-5 space-y-4"
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!busy) void submitAgent();
                  }}
                >
                  <Field label="Login">
                    <TextInput
                      autoComplete="username"
                      autoCapitalize="none"
                      value={login}
                      onChange={(e) => setLogin(e.target.value)}
                      placeholder="Login yoki telefon raqam"
                      maxLength={40}
                    />
                  </Field>
                  <Field label="Parol">
                    <PasswordInput autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                  </Field>
                  <Button type="submit" disabled={busy} className="h-12 w-full rounded-xl text-base font-semibold">
                    {busy ? "Kuting…" : "Kirish"}
                  </Button>
                  <p className="text-center text-sm text-muted-foreground">Agent va Ekspeditor hisobini faqat rahbar yaratadi va yangilaydi.</p>
                </form>
              ) : (
                <>
                  <form
                    className="mt-5 space-y-4"
                    noValidate
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!busy) void submitDirector();
                    }}
                  >
                    {mode === "royxat" ? (
                      <Field label="Ism va familiya">
                        <TextInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} />
                      </Field>
                    ) : null}
                    <Field label="Email">
                      <TextInput
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="ism@example.com"
                      />
                    </Field>
                    {mode !== "tiklash" ? (
                      <Field label="Parol">
                        <PasswordInput
                          autoComplete={mode === "kirish" ? "current-password" : "new-password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Kamida 8 ta belgi"
                        />
                      </Field>
                    ) : null}
                    <Button type="submit" disabled={busy} className="h-12 w-full rounded-xl text-base font-semibold">
                      {busy ? "Kuting…" : mode === "kirish" ? "Kirish" : mode === "royxat" ? "Hisob yaratish" : "Havola yuborish"}
                    </Button>
                  </form>

                  <div className="mt-4 flex flex-col items-center gap-2 text-sm">
                    {mode === "kirish" ? (
                      <>
                        <button type="button" className="font-medium text-primary" onClick={() => setMode("tiklash")}>
                          Parolni unutdingizmi?
                        </button>
                        <button type="button" className="font-medium text-primary" onClick={() => setMode("royxat")}>
                          Hisobingiz yo'qmi? Ro'yxatdan o'ting
                        </button>
                      </>
                    ) : (
                      <button type="button" className="font-medium text-primary" onClick={() => setMode("kirish")}>
                        Hisobingiz bormi? Kirish
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
