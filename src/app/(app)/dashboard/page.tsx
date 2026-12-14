import { Suspense } from "react";
import { getDashboardGerencialData } from "@/lib/data/dashboard";
import { DashboardGerencialClient } from "@/components/dashboard-gerencial/DashboardGerencialClient";
import { EMPTY_DASHBOARD_FILTERS } from "@/components/dashboard-gerencial/types";

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-56 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-slate-200" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-8 w-44 animate-pulse rounded-full bg-slate-200" />
          <div className="h-8 w-24 animate-pulse rounded-lg bg-slate-200" />
        </div>
      </div>

      <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 h-44 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs" />
        <div className="lg:col-span-8 grid grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs"
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 h-80 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs" />
        <div className="lg:col-span-5 h-80 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs" />
      </div>

      <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs" />
    </div>
  );
}

async function DashboardGerencialLoader() {
  const data = await getDashboardGerencialData(EMPTY_DASHBOARD_FILTERS);
  return <DashboardGerencialClient initialData={data} />;
}

export default function DashboardGerencialPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardGerencialLoader />
    </Suspense>
  );
}
