"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, Circle } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";

const INPUT_CLASS =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0a8ac8] focus:outline-none focus:ring-2 focus:ring-[#0a8ac8]/25 disabled:bg-slate-50";

export default function TrocarSenhaPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rules = [
    { ok: newPassword.length >= 8, label: "Mínimo de 8 caracteres" },
    { ok: /[0-9]/.test(newPassword), label: "Ao menos um número" },
    {
      ok: /[^A-Za-z0-9]/.test(newPassword),
      label: "Ao menos um caractere especial (ex.: @ # $ % !)",
    },
    {
      ok: confirmPassword.length > 0 && newPassword === confirmPassword,
      label: "Repetição igual à nova senha",
    },
  ];
  const allOk = rules.every((r) => r.ok);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError(null);

    if (!allOk) {
      setError("A nova senha ainda não atende a todos os requisitos.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setError(payload.error || "Não foi possível alterar a senha.");
        return;
      }

      // Encerra a sessão e volta para o login.
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
      router.push("/login?senha=alterada");
      router.refresh();
    } catch {
      setError("Falha de conexão com o servidor. Tente novamente em instantes.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCancel() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.push("/login");
    router.refresh();
  }

  return (
    <AuthShell>
      <h2 className="text-2xl font-bold text-[#063b68]">Cadastrar nova senha</h2>
      <p className="mt-1 text-sm text-slate-500">
        Por segurança, troque a senha padrão antes de continuar.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="senha-atual"
            className="block text-sm font-medium text-slate-700"
          >
            Senha padrão (atual)
          </label>
          <input
            id="senha-atual"
            type="password"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            disabled={loading}
            className={INPUT_CLASS}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="nova-senha"
            className="block text-sm font-medium text-slate-700"
          >
            Nova senha
          </label>
          <input
            id="nova-senha"
            type="password"
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            disabled={loading}
            className={INPUT_CLASS}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="repetir-senha"
            className="block text-sm font-medium text-slate-700"
          >
            Repetir nova senha
          </label>
          <input
            id="repetir-senha"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={loading}
            className={INPUT_CLASS}
          />
        </div>

        <ul className="space-y-1 text-xs">
          {rules.map((rule) => (
            <li
              key={rule.label}
              className={`flex items-center gap-1.5 ${
                rule.ok ? "text-emerald-700" : "text-slate-500"
              }`}
            >
              {rule.ok ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Circle className="h-3 w-3" />
              )}
              {rule.label}
            </li>
          ))}
        </ul>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={loading || !allOk}
          className="w-full rounded-md bg-[#0a6fa8] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#063b68] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a8ac8] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Salvando..." : "Salvar nova senha"}
        </button>

        <button
          type="button"
          onClick={() => void handleCancel()}
          disabled={loading}
          className="w-full text-center text-xs font-medium text-slate-500 hover:text-[#063b68]"
        >
          Cancelar e voltar ao login
        </button>
      </form>
    </AuthShell>
  );
}
