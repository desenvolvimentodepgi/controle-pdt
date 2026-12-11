import { Suspense } from "react";
import { notFound } from "next/navigation";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import { listarProcessos } from "@/lib/contratos/consultas";
import { LicitacoesHome } from "@/components/contratos/LicitacoesHome";

function ContratosListSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-5 animate-pulse">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-8 w-56 rounded-lg bg-slate-200" />
          <div className="h-4 w-96 rounded bg-slate-100" />
        </div>
        <div className="h-10 w-36 rounded-lg bg-slate-200" />
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="h-10 rounded-lg bg-slate-100" />
        <div className="h-64 rounded-lg bg-slate-100" />
      </div>
    </div>
  );
}

async function LicitacoesLoader() {
  const initialData = await listarProcessos({
    escopo: "licitacoes",
    q: "",
    modalidade: "",
    etapa: "",
    arquivados: false,
    page: 1,
  });
  return <LicitacoesHome initialData={initialData} />;
}

export default function LicitacoesPage() {
  if (!contratosHabilitados) notFound();
  return (
    <Suspense fallback={<ContratosListSkeleton />}>
      <LicitacoesLoader />
    </Suspense>
  );
}
