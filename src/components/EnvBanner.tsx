const AMBIENTE = (process.env.NEXT_PUBLIC_AMBIENTE ?? "").trim().toUpperCase();

/** True quando o ambiente está marcado como homologação. */
export const IS_HOMOLOGACAO = AMBIENTE === "HOMOLOGACAO";

/** Faixa de aviso exibida apenas no ambiente de homologação. */
export function EnvBanner() {
  if (!IS_HOMOLOGACAO) return null;
  return (
    <div
      role="status"
      className="sticky top-0 z-50 h-7 w-full flex items-center justify-center bg-amber-400 px-3 text-center text-xs font-bold uppercase tracking-[0.2em] text-amber-950"
    >
      Ambiente de homologação — dados de teste
    </div>
  );
}

/** Selo compacto para o cabeçalho do sistema. */
export function EnvChip() {
  if (!IS_HOMOLOGACAO) return null;
  return (
    <span className="rounded bg-amber-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-950">
      Homologação
    </span>
  );
}
