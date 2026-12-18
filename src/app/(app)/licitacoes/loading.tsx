export default function LicitacoesLoading() {
  return (
    <div className="mx-auto max-w-[1600px] space-y-5 animate-pulse" aria-busy="true" aria-label="Carregando licitações">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="surface-inset h-8 w-56 rounded-lg" />
          <div className="surface-inset h-4 w-96 max-w-full rounded" />
        </div>
        <div className="surface-inset h-10 w-36 rounded-lg" />
      </div>
      <div className="surface-card rounded-xl p-5 space-y-4">
        <div className="surface-inset h-10 rounded-lg" />
        <div className="surface-inset h-64 rounded-lg" />
      </div>
    </div>
  );
}
