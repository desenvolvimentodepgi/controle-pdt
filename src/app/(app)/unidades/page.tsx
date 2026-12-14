import { Suspense } from "react";
import { getUnidadesPlanoData } from "@/lib/data/unidades";
import {
  UnidadesPlanoClient,
  type InitialUnidadesFilters,
} from "@/components/plano-trabalho/UnidadesPlanoClient";

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0]?.trim() ?? "";
  return typeof value === "string" ? value.trim() : "";
}

function parseInitialFilters(params: RawSearchParams): InitialUnidadesFilters {
  const rawCusteio = firstParam(params.custeio).toUpperCase();
  return {
    q: firstParam(params.q),
    servico: firstParam(params.servico),
    custeio:
      rawCusteio === "REGULAR" || rawCusteio === "INVESTIMENTO"
        ? rawCusteio
        : "",
    categoria: firstParam(params.categoria),
    contratoGestao: firstParam(params.contratoGestao),
    statusRevisao: firstParam(params.statusRevisao),
  };
}

function UnidadesSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-72 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded bg-slate-200" />
        </div>
        <div className="h-9 w-44 animate-pulse rounded-lg bg-slate-200" />
      </div>

      <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white shadow-xs" />

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div
            key={n}
            className="h-14 animate-pulse rounded-lg bg-slate-100"
          />
        ))}
      </div>
    </div>
  );
}

async function UnidadesPlanoLoader({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const resolved = await searchParams;
  const initialFilters = parseInitialFilters(resolved);
  const initialData = await getUnidadesPlanoData({
    q: initialFilters.q,
    servico: initialFilters.servico,
    custeio: initialFilters.custeio,
    categoria: initialFilters.categoria,
    contratoGestao: initialFilters.contratoGestao,
    statusRevisao: initialFilters.statusRevisao,
  });

  const filtersKey = JSON.stringify(initialFilters);

  return (
    <UnidadesPlanoClient
      key={filtersKey}
      initialData={initialData}
      initialFilters={initialFilters}
    />
  );
}

export default function UnidadesPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <Suspense fallback={<UnidadesSkeleton />}>
      <UnidadesPlanoLoader searchParams={searchParams} />
    </Suspense>
  );
}
