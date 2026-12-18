export default function FiscaisLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Carregando fiscais de contrato">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="surface-inset h-7 w-60 rounded-lg" />
          <div className="surface-inset h-4 w-80 max-w-full rounded" />
        </div>
        <div className="surface-inset h-9 w-36 rounded-lg" />
      </div>
      <div className="surface-card rounded-xl p-5 space-y-3">
        <div className="surface-inset h-10 rounded-lg" />
        {[1, 2, 3, 4, 5].map((n) => (
          <div key={n} className="surface-inset h-12 rounded-lg" />
        ))}
      </div>
    </div>
  );
}
