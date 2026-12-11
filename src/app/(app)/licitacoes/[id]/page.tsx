import { Suspense } from "react";
import { notFound } from "next/navigation";
import { contratosHabilitados } from "@/lib/contratos/ambiente";
import { detalharProcesso } from "@/lib/contratos/consultas";
import { ErroContratacao } from "@/lib/contratos/operacoes";
import { ContratosDetalhe } from "@/components/contratos/ContratosDetalhe";

function ProcessoDetalheSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-5 animate-pulse">
      <div className="space-y-2">
        <div className="h-4 w-36 rounded bg-slate-200" />
        <div className="h-8 w-80 rounded-lg bg-slate-200" />
        <div className="h-4 w-64 rounded bg-slate-100" />
      </div>
      <div className="h-48 rounded-xl border border-slate-200 bg-white" />
      <div className="h-56 rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

async function LicitacaoDetalheLoader({ id }: { id: string }) {
  try {
    const initialData = await detalharProcesso(id);
    return <ContratosDetalhe id={id} modulo="licitacoes" initialData={initialData} />;
  } catch (error) {
    if (error instanceof ErroContratacao && error.status === 404) {
      notFound();
    }
    throw error;
  }
}

export default async function LicitacaoDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!contratosHabilitados) notFound();
  const { id } = await params;
  return (
    <Suspense fallback={<ProcessoDetalheSkeleton />}>
      <LicitacaoDetalheLoader id={id} />
    </Suspense>
  );
}
