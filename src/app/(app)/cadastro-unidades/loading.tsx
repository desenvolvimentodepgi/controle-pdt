export default function CadastroUnidadesLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Carregando cadastro de unidades">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="surface-inset h-5 w-32 rounded-full" />
          <div className="surface-inset h-7 w-56 rounded" />
          <div className="surface-inset h-4 w-96 max-w-full rounded" />
        </div>
        <div className="flex items-center gap-2">
          <div className="surface-inset h-9 w-28 rounded-lg" />
          <div className="surface-inset h-9 w-36 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="surface-card h-28 rounded-xl" />
        ))}
      </div>

      <div className="surface-card h-28 rounded-xl" />

      <div className="surface-card rounded-xl p-6 space-y-3">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div key={n} className="surface-inset h-12 rounded-lg" />
        ))}
      </div>
    </div>
  );
}
