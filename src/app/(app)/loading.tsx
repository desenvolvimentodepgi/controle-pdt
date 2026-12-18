export default function AppRouteLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Carregando página">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="surface-inset h-7 w-56 rounded-lg" />
          <div className="surface-inset h-4 w-80 max-w-full rounded" />
        </div>
        <div className="surface-inset h-9 w-36 rounded-lg" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="surface-card h-28 rounded-xl p-4" />
        ))}
      </div>

      <div className="surface-card rounded-xl p-5 space-y-3">
        {[1, 2, 3, 4, 5].map((n) => (
          <div key={n} className="surface-inset h-12 rounded-lg" />
        ))}
      </div>
    </div>
  );
}
