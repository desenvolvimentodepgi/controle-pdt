export default function DashboardLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Carregando Dashboard Gerencial">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="surface-inset h-7 w-56 rounded" />
          <div className="surface-inset h-4 w-80 max-w-full rounded" />
        </div>
        <div className="flex items-center gap-2">
          <div className="surface-inset h-8 w-44 rounded-full" />
          <div className="surface-inset h-8 w-24 rounded-lg" />
        </div>
      </div>

      <div className="surface-card h-20 rounded-xl" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 surface-card h-44 rounded-xl" />
        <div className="lg:col-span-8 grid grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="surface-card h-20 rounded-xl" />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 surface-card h-80 rounded-xl" />
        <div className="lg:col-span-5 surface-card h-80 rounded-xl" />
      </div>

      <div className="surface-card h-72 rounded-xl" />
    </div>
  );
}
