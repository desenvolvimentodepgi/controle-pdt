import { Suspense } from "react";
import { getSessionUser } from "@/lib/auth";
import { getRevisaoDetalheData } from "@/lib/data/revisoes";
import { RevisaoDetalheClient } from "@/components/revisao/RevisaoDetalheClient";

function RevisaoDetalheSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-6 w-36 rounded bg-slate-200" />
      <div className="h-16 rounded-xl border border-slate-200 bg-white" />
      <div className="h-44 rounded-xl border border-slate-200 bg-white" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="h-28 rounded-xl border border-slate-200 bg-white" />
        ))}
      </div>
      <div className="h-64 rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

async function RevisaoDetalheLoader({ id }: { id: string }) {
  const session = await getSessionUser();
  const user = { role: session?.role ?? ("REVISOR" as const) };
  const initialData = await getRevisaoDetalheData(user, id);
  return <RevisaoDetalheClient key={id} id={id} initialData={initialData} />;
}

export default async function RevisaoDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <Suspense fallback={<RevisaoDetalheSkeleton />}>
      <RevisaoDetalheLoader id={id} />
    </Suspense>
  );
}
