import { Suspense } from "react";
import { AuthShell } from "@/components/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolved = await searchParams;
  const senhaParam = Array.isArray(resolved.senha) ? resolved.senha[0] : resolved.senha;
  const initialNotice =
    senhaParam === "alterada"
      ? "Senha alterada com sucesso. Entre com a nova senha."
      : null;

  return (
    <AuthShell>
      <h2 className="text-2xl font-bold text-[#063b68]">Entrar</h2>
      <p className="mt-1 text-sm text-slate-500">
        Use o e-mail e a senha cadastrados.
      </p>

      <Suspense fallback={null}>
        <LoginForm initialNotice={initialNotice} />
      </Suspense>

      <p className="mt-6 text-xs leading-relaxed text-slate-500">
        Esqueceu a senha ou precisa de acesso? Procure o Diretor ou o Analista
        para cadastrar ou redefinir sua senha.
      </p>
    </AuthShell>
  );
}
