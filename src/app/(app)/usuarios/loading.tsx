export default function UsuariosLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Carregando usuários e backup">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="surface-inset h-7 w-48 rounded-lg" />
          <div className="surface-inset h-4 w-80 max-w-full rounded" />
        </div>
        <div className="surface-inset h-10 w-36 rounded-lg" />
      </div>
      <div className="surface-card h-64 rounded-xl" />
    </div>
  );
}
