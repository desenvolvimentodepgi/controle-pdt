import { Suspense } from "react";
import { UsuariosBackupClient } from "@/components/usuarios/UsuariosBackupClient";

function UsuariosSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-7 w-48 rounded-lg bg-slate-200" />
          <div className="h-4 w-80 rounded bg-slate-100" />
        </div>
        <div className="h-10 w-36 rounded-lg bg-slate-200" />
      </div>
      <div className="h-64 rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function UsuariosBackupPage() {
  return (
    <Suspense fallback={<UsuariosSkeleton />}>
      <UsuariosBackupClient />
    </Suspense>
  );
}
