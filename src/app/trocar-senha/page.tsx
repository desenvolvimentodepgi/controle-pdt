import { AuthShell } from "@/components/AuthShell";
import { TrocarSenhaForm } from "@/components/auth/TrocarSenhaForm";

export default function TrocarSenhaPage() {
  return (
    <AuthShell>
      <h2 className="text-2xl font-bold text-[#063b68]">Cadastrar nova senha</h2>
      <p className="mt-1 text-sm text-slate-500">
        Por segurança, troque a senha padrão antes de continuar.
      </p>

      <TrocarSenhaForm />
    </AuthShell>
  );
}
