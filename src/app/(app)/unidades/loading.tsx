export default function UnidadesLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Carregando Planos de Trabalho">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="surface-inset h-7 w-72 rounded" />
          <div className="surface-inset h-4 w-96 max-w-full rounded" />
        </div>
        <div className="surface-inset h-9 w-44 rounded-lg" />
      </div>

      <div className="surface-card h-28 rounded-xl" />

      <div className="surface-card rounded-xl p-4 space-y-3">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div key={n} className="surface-inset h-14 rounded-lg" />
        ))}
      </div>
    </div>
  );
}
