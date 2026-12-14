import {
  AUDIT_ACTION_LABELS,
  CUSTEIO_COLORS,
  CUSTEIO_LABELS,
  ORIGEM_ITEM_COLORS,
  ORIGEM_ITEM_LABELS,
  RESULTADO_RETORNO_COLORS,
  RESULTADO_RETORNO_LABELS,
  ROLE_COLORS,
  ROLE_LABELS,
  SINALIZACAO_COLORS,
  SINALIZACAO_LABELS,
  STATUS_CONTRATO_COLORS,
  STATUS_CONTRATO_LABELS,
  STATUS_ENVIO_SEI_COLORS,
  STATUS_ENVIO_SEI_LABELS,
  STATUS_REVISAO_COLORS,
  STATUS_REVISAO_LABELS,
  TIPO_CONTRATO_COLORS,
  TIPO_CONTRATO_LABELS,
  TIPO_CUSTEIO_REVISAO_COLORS,
  TIPO_CUSTEIO_REVISAO_LABELS,
  getEnumColor,
  getEnumLabel,
} from "@/lib/format";

export type StatusBadgeKind =
  | "statusRevisao"
  | "statusEnvioSei"
  | "statusContrato"
  | "tipoContrato"
  | "custeio"
  | "tipoCusteioRevisao"
  | "resultadoRetorno"
  | "role"
  | "origemItem"
  | "sinalizacao"
  | "auditAction";

const AUDIT_ACTION_COLORS: Record<string, string> = {
  CREATE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  UPDATE: "bg-sky-50 text-sky-700 border-sky-200",
  ARCHIVE: "bg-slate-100 text-slate-700 border-slate-300",
  RESTORE: "bg-teal-50 text-teal-700 border-teal-200",
  SUBMIT_REVISION: "bg-blue-50 text-blue-700 border-blue-200",
  SEND_TO_GCG: "bg-cyan-50 text-cyan-700 border-cyan-200",
  REGISTER_RETURN: "bg-indigo-50 text-indigo-700 border-indigo-200",
  CONCLUDE_REVISION: "bg-emerald-50 text-emerald-700 border-emerald-200",
  POST_LOCK_CORRECTION: "bg-amber-50 text-amber-800 border-amber-200",
  RETURN_TO_SECTOR: "bg-orange-50 text-orange-700 border-orange-200",
  BACKUP_CREATE: "bg-slate-100 text-slate-700 border-slate-200",
};

const KIND_MAPS: Record<
  StatusBadgeKind,
  { labels: Record<string, string>; colors: Record<string, string> }
> = {
  statusRevisao: {
    labels: STATUS_REVISAO_LABELS,
    colors: STATUS_REVISAO_COLORS,
  },
  statusEnvioSei: {
    labels: STATUS_ENVIO_SEI_LABELS,
    colors: STATUS_ENVIO_SEI_COLORS,
  },
  statusContrato: {
    labels: STATUS_CONTRATO_LABELS,
    colors: STATUS_CONTRATO_COLORS,
  },
  tipoContrato: {
    labels: TIPO_CONTRATO_LABELS,
    colors: TIPO_CONTRATO_COLORS,
  },
  custeio: {
    labels: CUSTEIO_LABELS,
    colors: CUSTEIO_COLORS,
  },
  tipoCusteioRevisao: {
    labels: TIPO_CUSTEIO_REVISAO_LABELS,
    colors: TIPO_CUSTEIO_REVISAO_COLORS,
  },
  resultadoRetorno: {
    labels: RESULTADO_RETORNO_LABELS,
    colors: RESULTADO_RETORNO_COLORS,
  },
  role: {
    labels: ROLE_LABELS,
    colors: ROLE_COLORS,
  },
  origemItem: {
    labels: ORIGEM_ITEM_LABELS,
    colors: ORIGEM_ITEM_COLORS,
  },
  sinalizacao: {
    labels: SINALIZACAO_LABELS,
    colors: SINALIZACAO_COLORS,
  },
  auditAction: {
    labels: AUDIT_ACTION_LABELS,
    colors: AUDIT_ACTION_COLORS,
  },
};

export interface StatusBadgeProps {
  label?: string;
  colorClass?: string;
  kind?: StatusBadgeKind;
  value?: string | null;
  pendenteEmAtraso?: boolean;
  fallbackLabel?: string;
  size?: "sm" | "md";
  className?: string;
}

export function resolveBadgeMeta(
  kind: StatusBadgeKind,
  value: string | null | undefined,
  fallbackLabel = "—",
  pendenteEmAtraso = false
): { label: string; colorClass: string } {
  const map = KIND_MAPS[kind];
  if (!value) {
    return {
      label: fallbackLabel,
      colorClass: "bg-slate-100 text-slate-600 border-slate-200",
    };
  }

  if (kind === "statusEnvioSei") {
    switch (value) {
      case "PENDENTE":
        return pendenteEmAtraso
          ? {
              label: "Pendente (Em Atraso)",
              colorClass: "bg-rose-50 text-rose-700 border-rose-200",
            }
          : {
              label: "Pendente",
              colorClass: "bg-amber-50 text-amber-700 border-amber-200",
            };
      case "ENVIADO_NO_PRAZO":
        return {
          label: "Enviado no Prazo",
          colorClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        };
      case "ENVIADO_EM_ATRASO":
        return {
          label: "Enviado em Atraso",
          colorClass: "bg-rose-50 text-rose-700 border-rose-200",
        };
      case "ENVIADO_SEM_PRAZO":
        return {
          label: "Enviado (Sem Prazo)",
          colorClass: "bg-sky-50 text-sky-700 border-sky-200",
        };
      default:
        break;
    }
  }

  return {
    label: getEnumLabel(map.labels, value, fallbackLabel),
    colorClass: getEnumColor(map.colors, value),
  };
}

export function StatusBadge({
  label,
  colorClass,
  kind,
  value,
  pendenteEmAtraso = false,
  fallbackLabel = "—",
  size = "sm",
  className = "",
}: StatusBadgeProps) {
  const resolved = kind
    ? resolveBadgeMeta(kind, value, fallbackLabel, pendenteEmAtraso)
    : {
        label: label ?? fallbackLabel,
        colorClass: colorClass ?? "bg-slate-100 text-slate-700 border-slate-200",
      };

  const finalLabel = label ?? resolved.label;
  const finalColor = colorClass ?? resolved.colorClass;
  const sizeClass =
    size === "md" ? "px-2.5 py-1 text-xs" : "px-2.5 py-0.5 text-[11px]";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-medium leading-tight whitespace-nowrap ${sizeClass} ${finalColor} ${className}`.trim()}
    >
      {finalLabel}
    </span>
  );
}

export default StatusBadge;
