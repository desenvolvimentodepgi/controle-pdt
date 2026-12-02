"use client";

import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  Building2,
  Calendar,
  ChevronRight,
  FilePlus2,
  FileText,
  Layers,
  Pencil,
  Wallet,
} from "lucide-react";
import { formatCurrencyBRL, formatDateBR, roundCurrency } from "@/lib/format";
import { canManageUnit, isDirector } from "@/lib/permissions";
import type { SessionUser } from "@/types/domain";
import { RoleGuard } from "@/components/RoleGuard";
import { StatusBadge } from "@/components/StatusBadge";
import type { UnidadeDetail } from "./types";

export interface UnitHeaderProps {
  unidade: UnidadeDetail;
  user: SessionUser | null;
  onEditUnit: () => void;
  onToggleArchiveUnit: () => void;
}

export function UnitHeader({
  unidade,
  user,
  onEditUnit,
  onToggleArchiveUnit,
}: UnitHeaderProps) {
  const directorMode = isDirector(user);
  const isUnitActive = unidade.ativa && unidade.archivedAt === null;
  const startRevisionHref = `/revisoes/nova?contratoGestao=${encodeURIComponent(
    unidade.contratoGestao
  )}&unidadeId=${encodeURIComponent(unidade.id)}`;

  const valorRegularMensal = roundCurrency(unidade.valorRegular || 0);
  const valorRegularAnual = roundCurrency(valorRegularMensal * 12);
  const valorInvestimento = roundCurrency(unidade.valorInvestimento || 0);
  const valorTotalAnualizado = roundCurrency(
    valorRegularAnual + valorInvestimento
  );
  const regularAnualPct =
    valorTotalAnualizado > 0
      ? Math.round((valorRegularAnual / valorTotalAnualizado) * 100)
      : 0;
  const investimentoPct =
    valorTotalAnualizado > 0 ? Math.max(0, 100 - regularAnualPct) : 0;

  return (
    <header className="space-y-4">
      {/* Breadcrumb */}
      <nav
        aria-label="Caminho de navegação"
        className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-500"
      >
        <Link
          href="/unidades"
          className="font-medium text-slate-600 hover:text-blue-700 transition-colors"
        >
          Plano de Trabalho
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        <span className="font-semibold text-slate-900 truncate max-w-full">
          {unidade.nome}
        </span>
      </nav>

      {/* Banner de unidade arquivada/inativa */}
      {!unidade.ativa || unidade.archivedAt !== null ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <span className="font-semibold">Unidade inativa / arquivada</span>
            {unidade.archivedAt ? (
              <span className="ml-1 text-amber-800">
                em {formatDateBR(unidade.archivedAt)}.
              </span>
            ) : (
              "."
            )}{" "}
            Inclusão ou edição de linhas e início de revisões ficam bloqueados
            enquanto a unidade estiver inativa.
          </div>
          <RoleGuard user={user} allow={canManageUnit}>
            <button
              type="button"
              onClick={onToggleArchiveUnit}
              className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/70 transition-colors"
            >
              <ArchiveRestore className="h-3.5 w-3.5" />
              <span>Reativar Unidade</span>
            </button>
          </RoleGuard>
        </div>
      ) : null}

      {/* Card principal de identificação e ações */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                <Building2 className="h-3 w-3 text-slate-500" />
                {unidade.categoria}
              </span>

              <StatusBadge
                label={unidade.ativa ? "Unidade Ativa" : "Inativa / Arquivada"}
                colorClass={
                  unidade.ativa
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-slate-100 text-slate-600 border-slate-300"
                }
                size="sm"
              />

              {unidade.statusRevisaoMaisRecente ? (
                <div className="inline-flex items-center gap-1.5">
                  <StatusBadge
                    kind="statusRevisao"
                    value={unidade.statusRevisaoMaisRecente}
                    size="sm"
                  />
                  {unidade.ultimaRevisaoId ? (
                    <Link
                      href={`/revisoes/${unidade.ultimaRevisaoId}`}
                      className="text-xs font-medium text-blue-700 hover:underline truncate max-w-[200px]"
                      title={
                        unidade.ultimaRevisaoTitulo ?? "Abrir última revisão"
                      }
                    >
                      {unidade.ultimaRevisaoTitulo ?? "Ver revisão"}
                    </Link>
                  ) : null}
                </div>
              ) : (
                <StatusBadge
                  label="Sem revisão"
                  colorClass="bg-slate-100 text-slate-500 border-slate-200"
                  size="sm"
                />
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 break-words">
              {unidade.nome}
            </h1>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-slate-600">
              <div className="inline-flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-slate-400 shrink-0" />
                <span>Contrato de Gestão:</span>
                <strong className="font-semibold text-slate-900">
                  {unidade.contratoGestao}
                </strong>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-slate-400 shrink-0" />
                <span>Aditivo Atual:</span>
                <strong className="font-semibold text-slate-900">
                  {unidade.aditivoAtual}
                </strong>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
                <span>Vigência:</span>
                <strong className="font-semibold text-slate-900 tabular-nums">
                  {formatDateBR(unidade.vigenciaContratoGestao)}
                </strong>
              </div>
            </div>
          </div>

          {/* Botões de Ação */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isUnitActive ? (
              <Link
                href={startRevisionHref}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 transition-colors"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>Iniciar Revisão</span>
              </Link>
            ) : null}

            <RoleGuard user={user} allow={canManageUnit}>
              <button
                type="button"
                onClick={onEditUnit}
                className={
                  directorMode
                    ? "inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    : "inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                }
                title="Editar dados cadastrais da unidade"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Editar Unidade</span>
              </button>

              {unidade.ativa ? (
                <button
                  type="button"
                  onClick={onToggleArchiveUnit}
                  className={
                    directorMode
                      ? "inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                      : "inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2.5 text-sm font-medium text-rose-700 hover:bg-rose-50 transition-colors"
                  }
                  title="Arquivar unidade"
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span>Arquivar Unidade</span>
                </button>
              ) : null}
            </RoleGuard>
          </div>
        </div>
      </div>

      {/* Resumo Financeiro em 4 cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Regular (Mensal)
            </span>
            <StatusBadge kind="custeio" value="REGULAR" size="sm" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {formatCurrencyBRL(valorRegularMensal)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Custeio mensal recorrente vigente
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Regular (Anual ×12)
            </span>
            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              12 meses
            </span>
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {formatCurrencyBRL(valorRegularAnual)}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {valorTotalAnualizado > 0
              ? `${regularAnualPct}% do total anualizado`
              : "Sem custeio regular"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Investimento
            </span>
            <StatusBadge kind="custeio" value="INVESTIMENTO" size="sm" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {formatCurrencyBRL(valorInvestimento)}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {valorTotalAnualizado > 0
              ? `${investimentoPct}% do total anualizado (valor único)`
              : "Sem investimento vigente"}
          </p>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-blue-800">
              Total Anualizado
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {formatCurrencyBRL(valorTotalAnualizado)}
          </div>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            Regular × 12 + Investimento • {unidade.totalLinhas}{" "}
            {unidade.totalLinhas === 1 ? "linha ativa" : "linhas ativas"}
          </p>
        </div>
      </div>
    </header>
  );
}
