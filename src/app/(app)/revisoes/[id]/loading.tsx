export default function RevisaoDetalheLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Carregando detalhes da revisão">
      <div className="surface-inset h-6 w-36 rounded" />
      <div className="surface-card h-16 rounded-xl" />
      <div className="surface-card h-44 rounded-xl" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="surface-card h-28 rounded-xl" />
        ))}
      </div>
      <div className="surface-card h-64 rounded-xl" />
    </div>
  );
}
