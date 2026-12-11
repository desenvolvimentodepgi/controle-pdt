import { Suspense } from "react";
import { getRevisoesContratosData } from "@/lib/data/revisoes";
import { NovaRevisaoClient } from "@/components/revisao/NovaRevisaoClient";

function pickParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0]?.trim() ?? "";
  return value?.trim() ?? "";
}

function NovaRevisaoSkeleton() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-4 w-32 rounded bg-slate-200" />
        <div className="h-7 w-56 rounded-lg bg-slate-200" />
        <div className="h-4 w-80 rounded bg-slate-100" />
      </div>
      <div className="h-64 rounded-xl border border-slate-200 bg-white" />
      <div className="h-56 rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

async function NovaRevisaoLoader({
  queryContrato,
  queryUnidadeId,
}: {
  queryContrato: string;
  queryUnidadeId: string;
}) {
  const data = await getRevisoesContratosData();
  return (
    <NovaRevisaoClient
      initialContratos={data.contratos}
      initialQueryContrato={queryContrato}
      initialQueryUnidadeId={queryUnidadeId}
    />
  );
}

export default async function NovaRevisaoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolved = await searchParams;
  const queryContrato = pickParam(resolved.contratoGestao);
  const queryUnidadeId = pickParam(resolved.unidadeId);

  return (
    <Suspense fallback={<NovaRevisaoSkeleton />}>
      <NovaRevisaoLoader
        queryContrato={queryContrato}
        queryUnidadeId={queryUnidadeId}
      />
    </Suspense>
  );
}
