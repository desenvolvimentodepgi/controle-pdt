export default function RevisoesLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Carregando revisões">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="surface-inset h-7 w-48 rounded-lg" />
          <div className="surface-inset h-4 w-80 max-w-full rounded" />
        </div>
        <div className="surface-inset h-10 w-36 rounded-lg" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[1, 2, 3, 4, 5].map((n) => (
          <div key={n} className="surface-card h-24 rounded-xl p-4" />
        ))}
      </div>
      <div className="surface-card h-24 rounded-xl" />
      <div className="surface-card h-64 rounded-xl" />
    </div>
  );
}
