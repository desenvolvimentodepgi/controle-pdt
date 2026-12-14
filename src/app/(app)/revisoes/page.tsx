import { Suspense } from "react";
import { getSessionUser } from "@/lib/auth";
import { getRevisoesListData } from "@/lib/data/revisoes";
import { RevisoesListClient } from "@/components/revisao/RevisoesListClient";

function pickParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0]?.trim() ?? "";
  return value?.trim() ?? "";
}

function RevisoesSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-7 w-48 rounded-lg bg-slate-200" />
          <div className="h-4 w-80 rounded bg-slate-100" />
        </div>
        <div className="h-10 w-36 rounded-lg bg-slate-200" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="h-24 rounded-xl border border-slate-200 bg-white p-4" />
        ))}
      </div>
      <div className="h-24 rounded-xl border border-slate-200 bg-white" />
      <div className="h-64 rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

async function RevisoesLoader({
  status,
  contratoGestao,
  q,
}: {
  status: string;
  contratoGestao: string;
  q: string;
}) {
  const session = await getSessionUser();
  const user = { role: session?.role ?? ("REVISOR" as const) };

  const [initialData, kpiData] = status
    ? await Promise.all([
        getRevisoesListData(user, { status, contratoGestao, q }),
        getRevisoesListData(user, { contratoGestao, q }),
      ])
    : [await getRevisoesListData(user, { contratoGestao, q }), null];

  return (
    <RevisoesListClient
      initialData={initialData}
      initialKpiSource={kpiData?.revisoes}
      initialFilters={{ status, contratoGestao, q }}
    />
  );
}

export default async function RevisoesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolved = await searchParams;
  const status = pickParam(resolved.status);
  const contratoGestao = pickParam(resolved.contratoGestao);
  const q = pickParam(resolved.q);

  return (
    <Suspense fallback={<RevisoesSkeleton />}>
      <RevisoesLoader status={status} contratoGestao={contratoGestao} q={q} />
    </Suspense>
  );
}
