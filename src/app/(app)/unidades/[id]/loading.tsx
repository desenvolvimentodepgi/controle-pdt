export default function UnidadeDetalheLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Carregando detalhes da unidade">
      <div className="surface-inset h-5 w-48 rounded" />
      <div className="surface-card rounded-xl p-6 space-y-3">
        <div className="surface-inset h-6 w-40 rounded" />
        <div className="surface-inset h-8 w-3/4 max-w-lg rounded" />
        <div className="surface-inset h-4 w-2/3 max-w-md rounded" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="surface-card h-28 rounded-xl" />
        ))}
      </div>
      <div className="surface-card h-64 rounded-xl" />
    </div>
  );
}
