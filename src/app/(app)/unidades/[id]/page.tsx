import { Suspense } from "react";
import { getUnidadeDetalheData } from "@/lib/data/unidades";
import { UnidadeDetalheClient } from "@/components/unidade/UnidadeDetalheClient";

function UnidadeDetalheSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 shadow-xs">
        <div className="h-6 w-40 animate-pulse rounded bg-slate-200" />
        <div className="h-8 w-3/4 max-w-lg animate-pulse rounded bg-slate-200" />
        <div className="h-4 w-2/3 max-w-md animate-pulse rounded bg-slate-200" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs"
          />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs" />
    </div>
  );
}

async function UnidadeDetalheLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getUnidadeDetalheData(id);
  return <UnidadeDetalheClient key={id} id={id} initialData={data} />;
}

export default function UnidadeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<UnidadeDetalheSkeleton />}>
      <UnidadeDetalheLoader params={params} />
    </Suspense>
  );
}
