import { Suspense } from "react";
import { getSessionUser } from "@/lib/auth";
import { getCadastroUnidadesData } from "@/lib/data/unidades";
import { canManageUnit } from "@/lib/permissions";
import { CadastroUnidadesClient } from "@/components/cadastro-unidades/CadastroUnidadesClient";

function CadastroUnidadesSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-5 w-32 animate-pulse rounded-full bg-slate-200" />
          <div className="h-7 w-56 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded bg-slate-200" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-28 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-9 w-36 animate-pulse rounded-lg bg-slate-200" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs"
          />
        ))}
      </div>

      <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs" />

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div key={n} className="h-12 animate-pulse rounded-lg bg-slate-100" />
        ))}
      </div>
    </div>
  );
}

async function CadastroUnidadesLoader() {
  const session = await getSessionUser();
  if (!canManageUnit(session)) {
    return <CadastroUnidadesClient initialData={null} />;
  }

  const initialData = await getCadastroUnidadesData();
  return <CadastroUnidadesClient initialData={initialData} />;
}

export default function CadastroUnidadesPage() {
  return (
    <Suspense fallback={<CadastroUnidadesSkeleton />}>
      <CadastroUnidadesLoader />
    </Suspense>
  );
}
