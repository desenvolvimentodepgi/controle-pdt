"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Eye,
  EyeOff,
  Lock,
  Mail,
} from "lucide-react";

interface DemoCredential {
  label: string;
  roleLabel: string;
  email: string;
  password: string;
}

const DEMO_CREDENTIALS: DemoCredential[] = [
  {
    label: "Lucas",
    roleLabel: "Analista Administrativo",
    email: "analista@pdt.gov.br",
    password: "Analista@123",
  },
  {
    label: "Mariana",
    roleLabel: "Setor de Revisão e Contratos",
    email: "revisao@pdt.gov.br",
    password: "Revisao@123",
  },
  {
    label: "Carlos",
    roleLabel: "Diretor",
    email: "diretor@pdt.gov.br",
    password: "Diretor@123",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showDemo, setShowDemo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Informe seu e-mail corporativo e sua senha para entrar.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setError(
          payload.error ||
            "Não foi possível autenticar. Verifique seu e-mail e senha."
        );
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Falha de conexão com o servidor. Tente novamente em instantes.");
    } finally {
      setLoading(false);
    }
  }

  function applyDemoCredential(cred: DemoCredential) {
    setEmail(cred.email);
    setPassword(cred.password);
    setError(null);
  }

  return (
    <div className="min-h-screen flex flex-col justify-center bg-slate-50 px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        {/* Cabeçalho institucional */}
        <div className="text-center space-y-2.5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
            <ClipboardCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Controle de PDT
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Gestão Corporativa de Planos de Trabalho e Revisões
            </p>
          </div>
        </div>

        {/* Card de Autenticação */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
          <div className="mb-5 border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Acesso Restrito
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Utilize suas credenciais internas para acessar o sistema.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                E-mail corporativo
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  placeholder="nome@pdt.gov.br"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-700"
              >
                Senha
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Autenticando..." : "Entrar no Sistema"}
            </button>
          </form>
        </div>

        {/* Bloco discreto colapsável com credenciais de demonstração */}
        <div className="rounded-xl border border-slate-200 bg-white/80 shadow-2xs">
          <button
            type="button"
            onClick={() => setShowDemo((prev) => !prev)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium text-slate-600 hover:text-slate-900"
            aria-expanded={showDemo}
          >
            <span>Credenciais de demonstração (v1)</span>
            {showDemo ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {showDemo ? (
            <div className="border-t border-slate-100 px-4 py-3 space-y-2">
              <p className="text-[11px] text-slate-500">
                Clique em um perfil abaixo para preencher os campos de acesso:
              </p>
              <div className="space-y-1.5">
                {DEMO_CREDENTIALS.map((cred) => (
                  <button
                    key={cred.email}
                    type="button"
                    onClick={() => applyDemoCredential(cred)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/50"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800">
                        {cred.label} — {cred.roleLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {cred.email} · {cred.password}
                      </div>
                    </div>
                    <span className="ml-2 shrink-0 text-[11px] font-semibold text-blue-700">
                      Preencher
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
