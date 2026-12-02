"use client";

import {
  AlertTriangle,
  Check,
  Clock,
  FileEdit,
  GitCompare,
  RotateCcw,
} from "lucide-react";
import type { StatusRevisao } from "@/types/domain";

interface StepConfig {
  key: "ELABORACAO" | "AGUARDANDO_RESPOSTA" | "EM_COMPARACAO" | "CONCLUIDA";
  label: string;
  subtitle: string;
  icon: typeof FileEdit;
}

const STEPS: StepConfig[] = [
  {
    key: "ELABORACAO",
    label: "Em Elaboração",
    subtitle: "Montagem e ajustes",
    icon: FileEdit,
  },
  {
    key: "AGUARDANDO_RESPOSTA",
    label: "Aguardando Resposta",
    subtitle: "Solicitação travada",
    icon: Clock,
  },
  {
    key: "EM_COMPARACAO",
    label: "Em Comparação",
    subtitle: "Solicitado × Aprovado",
    icon: GitCompare,
  },
  {
    key: "CONCLUIDA",
    label: "Concluída",
    subtitle: "Aplicada ao PDT",
    icon: Check,
  },
];

function resolveStepIndex(status: StatusRevisao): number {
  switch (status) {
    case "EM_ELABORACAO":
    case "DEVOLVIDA_SETOR":
      return 0;
    case "AGUARDANDO_RESPOSTA":
      return 1;
    case "EM_COMPARACAO":
      return 2;
    case "CONCLUIDA":
      return 3;
    default:
      return 0;
  }
}

export interface RevisaoStepperProps {
  status: StatusRevisao;
  motivoDevolucao?: string | null;
}

export function RevisaoStepper({ status, motivoDevolucao }: RevisaoStepperProps) {
  const activeIndex = resolveStepIndex(status);
  const isDevolvida = status === "DEVOLVIDA_SETOR";

  return (
    <section
      aria-label="Fluxo da revisão"
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4"
    >
      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {STEPS.map((step, index) => {
          const isCompleted = index < activeIndex || (status === "CONCLUIDA" && index === 3);
          const isCurrent = index === activeIndex && status !== "CONCLUIDA";
          const Icon = isCurrent && isDevolvida ? RotateCcw : step.icon;

          let containerClass = "border-slate-200 bg-slate-50/70 text-slate-500";
          let iconWrapClass = "bg-slate-200/80 text-slate-600";
          let titleClass = "text-slate-600";
          let subtitleText = step.subtitle;
          let stepLabel = step.label;

          if (isCompleted) {
            containerClass = "border-emerald-200 bg-emerald-50/60 text-emerald-900";
            iconWrapClass = "bg-emerald-600 text-white";
            titleClass = "text-emerald-900";
          } else if (isCurrent && isDevolvida) {
            containerClass = "border-orange-300 bg-orange-50/80 text-orange-950 ring-1 ring-orange-200";
            iconWrapClass = "bg-orange-600 text-white";
            titleClass = "text-orange-950";
            stepLabel = "Devolvida ao Setor";
            subtitleText = "Aberta para correções";
          } else if (isCurrent) {
            containerClass = "border-blue-300 bg-blue-50/80 text-blue-950 ring-1 ring-blue-200";
            iconWrapClass = "bg-blue-700 text-white";
            titleClass = "text-blue-950";
          }

          return (
            <li
              key={step.key}
              className={`relative flex items-center gap-3 rounded-lg border px-3.5 py-3 transition-colors ${containerClass}`}
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconWrapClass}`}
              >
                {isCompleted ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider opacity-70">
                    Etapa {index + 1}
                  </span>
                  {isCurrent ? (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold uppercase ${
                        isDevolvida
                          ? "bg-orange-200/80 text-orange-900"
                          : "bg-blue-200/70 text-blue-900"
                      }`}
                    >
                      Atual
                    </span>
                  ) : null}
                </div>
                <div className={`truncate text-sm font-bold ${titleClass}`}>
                  {stepLabel}
                </div>
                <div className="truncate text-xs opacity-80">{subtitleText}</div>
              </div>
            </li>
          );
        })}
      </ol>

      {isDevolvida ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs sm:text-sm text-orange-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-orange-600 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              Esta revisão foi devolvida ao setor e está aberta para edição.
            </p>
            {motivoDevolucao ? (
              <p className="text-orange-800">
                <span className="font-semibold">Motivo registrado:</span> {motivoDevolucao}
              </p>
            ) : null}
            <p className="text-xs text-orange-800/90">
              Ajuste o cabeçalho ou os itens necessários e clique em &ldquo;Finalizar Envio (Travar Solicitação)&rdquo; para reenviar.
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
