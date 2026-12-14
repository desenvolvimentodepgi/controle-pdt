import { Suspense } from "react";
import { getPainelInicialData } from "@/lib/data/dashboard";
import { PainelInicialClient } from "@/components/dashboard-gerencial/PainelInicialClient";

function PainelInicialSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-44 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-slate-200" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-52 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-9 w-32 animate-pulse rounded-lg bg-slate-200" />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
          />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 h-80 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs" />
        <div className="lg:col-span-6 h-80 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs" />
      </div>

      <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs" />
    </div>
  );
}

async function PainelInicialLoader() {
  const data = await getPainelInicialData();
  return <PainelInicialClient initialData={data} />;
}

export default function PainelInicialPage() {
  return (
    <Suspense fallback={<PainelInicialSkeleton />}>
      <PainelInicialLoader />
    </Suspense>
  );
}
