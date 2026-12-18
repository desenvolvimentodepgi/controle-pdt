"use client";

import { useEffect, useMemo, useState } from "react";
import { useMediaQuery } from "@/hooks/useIsDesktop";
import {
  Archive,
  FileEdit,
  Filter,
  MessageSquarePlus,
  Pencil,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  CUSTEIO_LABELS,
  STATUS_CONTRATO_LABELS,
  formatCurrencyBRL,
  formatQuantityBR,
  normalizeSearchText,
  roundCurrency,
} from "@/lib/format";
import { derivarMetricasLinha } from "@/lib/contratos/situacao";
import {
  canCreateEditLinhaFull,
  canEditLinhaContractFields,
  isDirector,
} from "@/lib/permissions";
import {
  CUSTEIOS,
  STATUS_CONTRATO,
  type SessionUser,
} from "@/types/constants";
import { RoleGuard } from "@/components/RoleGuard";
import { StatusBadge } from "@/components/StatusBadge";
import { LinhaContratacao, camposContratuais } from "@/components/contratos/LinhaContratacao";
import type { LinhaPdtRecord } from "./types";

const PERCENT_FMT = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export interface UnitLinesSectionProps {
  linhas: LinhaPdtRecord[];
  unidadeAtiva: boolean;
  user: SessionUser | null;
  onCreateLinha: () => void;
  onEditLinhaFull: (linha: LinhaPdtRecord) => void;
  onEditLinhaContract: (linha: LinhaPdtRecord) => void;
  onEditObservacao: (linha: LinhaPdtRecord) => void;
  onArchiveLinha: (linha: LinhaPdtRecord) => void;
}

export function UnitLinesSection({
  linhas,
  unidadeAtiva,
  user,
  onCreateLinha,
  onEditLinhaFull,
  onEditLinhaContract,
  onEditObservacao,
  onArchiveLinha,
}: UnitLinesSectionProps) {
  const isDesktop = useMediaQuery("(min-width: 1280px)", true);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [custeioFilter, setCusteioFilter] = useState<string>("TODOS");
  const [statusFilter, setStatusFilter] = useState<string>("TODOS");
  const [expandedObsIds, setExpandedObsIds] = useState<Record<string, boolean>>(
    {}
  );

  useEffect(() => {
    if (!search.trim()) {
      setDebouncedSearch("");
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [search]);

  const canFullEdit = canCreateEditLinhaFull(user);
  const canEditObs = canEditLinhaContractFields(user);
  const canContractOnlyEdit = !canFullEdit && canEditObs;
  const directorMode = isDirector(user);

  const linhasComCampos = useMemo(
    () => linhas.map((linha) => ({ linha, campos: camposContratuais(linha) })),
    [linhas]
  );

  const filteredLinhas = useMemo(() => {
    const query = normalizeSearchText(debouncedSearch);

    return linhasComCampos.filter(({ linha, campos }) => {
      if (custeioFilter !== "TODOS" && linha.custeio !== custeioFilter) {
        return false;
      }

      if (statusFilter !== "TODOS") {
        if (campos.statusContratoAtual !== statusFilter) {
          return false;
        }
      }

      if (query) {
        const matches =
          normalizeSearchText(linha.descricao).includes(query) ||
          normalizeSearchText(linha.codigoLinha).includes(query) ||
          normalizeSearchText(campos.fornecedorNome).includes(query) ||
          normalizeSearchText(linha.contratacao?.sucessor?.nome).includes(query) ||
          normalizeSearchText(linha.contratacao?.sucessor?.sei).includes(query) ||
          normalizeSearchText(linha.area).includes(query) ||
          normalizeSearchText(campos.processoSeiContratacao).includes(query);
        if (!matches) return false;
      }

      return true;
    });
  }, [linhasComCampos, debouncedSearch, custeioFilter, statusFilter]);

  const filteredTotal = useMemo(() => {
    const sum = filteredLinhas.reduce(
      (acc, { linha }) => acc + (linha.ativa ? Number(linha.valorAtual) || 0 : 0),
      0
    );
    return roundCurrency(sum);
  }, [filteredLinhas]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    custeioFilter !== "TODOS" ||
    statusFilter !== "TODOS";

  function clearFilters() {
    setSearch("");
    setDebouncedSearch("");
    setCusteioFilter("TODOS");
    setStatusFilter("TODOS");
  }

  function toggleObs(id: string) {
    setExpandedObsIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <section
      id="servicos"
      className="scroll-mt-20 rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      {/* Cabeçalho do Bloco */}
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Serviços / Linhas Atuais do PDT
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
              {linhas.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Itens vigentes do Plano de Trabalho e situação atual da contratação.
          </p>
        </div>

        <RoleGuard user={user} allow={canCreateEditLinhaFull}>
          <button
            type="button"
            onClick={onCreateLinha}
            disabled={!unidadeAtiva}
            title={
              unidadeAtiva
                ? "Cadastrar nova linha no Plano de Trabalho"
                : "Reative a unidade para adicionar novas linhas"
            }
            className={
              directorMode
                ? "inline-flex items-center justify-center gap-1.5 self-start sm:self-auto rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                : "inline-flex items-center justify-center gap-1.5 self-start sm:self-auto rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-slate-800 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            }
          >
            <Plus className="h-4 w-4" />
            <span>Nova Linha de Despesa</span>
          </button>
        </RoleGuard>
      </div>

      {/* Filtros */}
      <div className="border-b border-slate-100 bg-slate-50/50 p-4 sm:px-5 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por descrição, código ou fornecedor..."
              aria-label="Buscar linhas do PDT"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                aria-label="Limpar busca"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          <div className="md:col-span-3">
            <select
              value={custeioFilter}
              onChange={(e) => setCusteioFilter(e.target.value)}
              aria-label="Filtrar por tipo de custeio"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="TODOS">Custeio: Todos</option>
              {CUSTEIOS.map((c) => (
                <option key={c} value={c}>
                  {CUSTEIO_LABELS[c]}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filtrar por status do contrato"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="TODOS">Status Contrato: Todos</option>
              {STATUS_CONTRATO.map((status) => (
                <option key={status} value={status}>
                  {STATUS_CONTRATO_LABELS[status]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-3">
            <span className="tabular-nums">
              Exibindo <strong className="text-slate-900">{filteredLinhas.length}</strong>{" "}
              de <strong className="text-slate-900">{linhas.length}</strong>{" "}
              {linhas.length === 1 ? "linha" : "linhas"}
            </span>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
              >
                <Filter className="h-3 w-3" />
                Limpar filtros
              </button>
            ) : null}
          </div>

          <div className="font-medium text-slate-700 tabular-nums">
            Total filtrado:{" "}
            <strong className="text-slate-900">
              {formatCurrencyBRL(filteredTotal)}
            </strong>
          </div>
        </div>
      </div>

      {/* Estado vazio */}
      {linhas.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-500">
          Nenhuma linha de serviço cadastrada para esta unidade até o momento.
        </div>
      ) : filteredLinhas.length === 0 ? (
        <div className="p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700">
            Nenhuma linha corresponde aos filtros selecionados.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            Limpar filtros aplicados
          </button>
        </div>
      ) : (
        isDesktop ? (
          /* Tabela Desktop */
          <div className="overflow-x-auto">
            <table className="w-full table-auto border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-3 py-3 whitespace-nowrap">Código / Área</th>
                  <th className="px-3 py-3">Descrição</th>
                  <th className="px-2.5 py-3 whitespace-nowrap">Custeio</th>
                  <th className="px-2.5 py-3 whitespace-nowrap text-right">
                    Qtd. / Vl. Unit.
                  </th>
                  <th className="px-3 py-3 whitespace-nowrap text-right">
                    Valor Total (PDT)
                  </th>
                  <th className="px-3 py-3 whitespace-nowrap text-right">
                    Valor Total Contratado
                  </th>
                  <th className="px-2.5 py-3 whitespace-nowrap">
                    Status / Tipo
                  </th>
                  <th className="px-2.5 py-3">Fornecedor / SEI</th>
                  <th className="px-2.5 py-3">Observação</th>
                  {canFullEdit || canContractOnlyEdit ? (
                    <th className="px-3 py-3 whitespace-nowrap text-right">
                      Ações
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredLinhas.map(({ linha, campos }) => {
                  const obsExpanded = Boolean(expandedObsIds[linha.id]);
                  const hasLongObs =
                    Boolean(linha.observacao) &&
                    (linha.observacao?.length ?? 0) > 70;
                  const metricas = derivarMetricasLinha(linha, linha.contratacao);

                  return (
                    <tr
                      key={linha.id}
                      className={`hover:bg-slate-50/80 transition-colors align-top ${
                        !linha.ativa ? "bg-slate-50/70 opacity-75" : ""
                      }`}
                    >
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-800">
                          {linha.codigoLinha || "—"}
                        </div>
                        {linha.area ? (
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {linha.area}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-slate-900 font-medium leading-relaxed break-words">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{linha.descricao}</span>
                          {!linha.ativa ? (
                            <StatusBadge
                              label="Inativa"
                              colorClass="bg-slate-200 text-slate-700 border-slate-300"
                              size="sm"
                            />
                          ) : null}
                        </div>
                        <LinhaContratacao linha={linha} />
                      </td>
                      <td className="px-2.5 py-3 whitespace-nowrap">
                        <StatusBadge
                          kind="custeio"
                          value={linha.custeio}
                          size="sm"
                        />
                      </td>
                      <td className="px-2.5 py-3 whitespace-nowrap text-right tabular-nums">
                        {metricas.quantidade !== null ||
                        metricas.valorUnitario !== null ? (
                          <div>
                            <span className="font-medium text-slate-800">
                              {formatQuantityBR(metricas.quantidade)}
                            </span>
                            <span className="mx-1 text-slate-400">×</span>
                            <span className="text-slate-600">
                              {formatCurrencyBRL(metricas.valorUnitario)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right font-bold text-slate-900 tabular-nums">
                        {formatCurrencyBRL(metricas.valorTotalPdt)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right tabular-nums">
                        {metricas.valorTotalContratado !== null ? (
                          <div>
                            <div className="font-bold text-slate-900">
                              {formatCurrencyBRL(metricas.valorTotalContratado)}
                            </div>
                            {metricas.diferenca !== null && (
                              <div
                                className={`text-[10px] font-semibold ${
                                  metricas.diferenca > 0
                                    ? "text-rose-600"
                                    : metricas.diferenca < 0
                                      ? "text-emerald-600"
                                      : "text-slate-500"
                                }`}
                              >
                                {metricas.diferenca > 0 ? "+" : ""}
                                {formatCurrencyBRL(metricas.diferenca)}
                                {metricas.percentualDiferenca !== null
                                  ? ` (${metricas.percentualDiferenca > 0 ? "+" : ""}${PERCENT_FMT.format(metricas.percentualDiferenca)}%)`
                                  : ""}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-2.5 py-3">
                        <div className="flex flex-col items-start gap-1">
                          {campos.statusContratoAtual ? (
                            <StatusBadge
                              kind="statusContrato"
                              value={campos.statusContratoAtual}
                              size="sm"
                            />
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                          {campos.tipoContratoAtual &&
                          campos.tipoContratoAtual !== "NAO_CONTRATADO" &&
                          campos.tipoContratoAtual !== "N_A" ? (
                            <StatusBadge
                              kind="tipoContrato"
                              value={campos.tipoContratoAtual}
                              size="sm"
                            />
                          ) : null}
                        </div>
                      </td>
                      <td className="px-2.5 py-3 max-w-[220px]">
                        <div className="space-y-0.5">
                          <div className="text-slate-700 break-words leading-snug">
                            {campos.fornecedorNome || (
                              <span className="text-slate-400">—</span>
                            )}
                          </div>
                          {campos.processoSeiContratacao ? (
                            <div className="font-mono text-[11px] text-slate-500 break-all">
                              SEI {campos.processoSeiContratacao}
                            </div>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-2.5 py-3 max-w-[210px] text-slate-600 leading-relaxed">
                        <div className="space-y-1.5">
                          {linha.observacao ? (
                            <div>
                              <p
                                className={
                                  obsExpanded
                                    ? "whitespace-pre-wrap break-words"
                                    : "line-clamp-2 break-words"
                                }
                                title={linha.observacao}
                              >
                                {linha.observacao}
                              </p>
                              {hasLongObs ? (
                                <button
                                  type="button"
                                  onClick={() => toggleObs(linha.id)}
                                  className="mt-0.5 text-[11px] font-semibold text-blue-700 hover:underline"
                                >
                                  {obsExpanded ? "Recolher" : "Ver completa"}
                                </button>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}

                          {canEditObs ? (
                            <div>
                              <button
                                type="button"
                                onClick={() => onEditObservacao(linha)}
                                disabled={!unidadeAtiva}
                                title={
                                  unidadeAtiva
                                    ? linha.observacao
                                      ? "Editar observação desta linha"
                                      : "Adicionar observação nesta linha"
                                    : "Reative a unidade para editar observações"
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <MessageSquarePlus className="h-3 w-3 text-blue-700" />
                                <span>
                                  {linha.observacao ? "Editar obs." : "Adicionar obs."}
                                </span>
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </td>

                      {canFullEdit || canContractOnlyEdit ? (
                        <td className="px-3 py-3 whitespace-nowrap text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canFullEdit ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onEditLinhaFull(linha)}
                                  className={
                                    directorMode
                                      ? "inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                                      : "inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                  }
                                  title="Editar linha do PDT"
                                >
                                  <Pencil className="h-3 w-3" />
                                  <span>Editar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onArchiveLinha(linha)}
                                  className={
                                    directorMode
                                      ? "inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                                      : "inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                                  }
                                  title="Arquivar linha do PDT"
                                >
                                  <Archive className="h-3 w-3" />
                                  <span>Arquivar</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onEditLinhaContract(linha)}
                                className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                              >
                                <FileEdit className="h-3 w-3" />
                                <span>Atualizar Contratação</span>
                              </button>
                            )}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* Cards Mobile / Tablet */
          <div className="divide-y divide-slate-200">
            {filteredLinhas.map(({ linha, campos }) => {
              const metricas = derivarMetricasLinha(linha, linha.contratacao);
              return (
              <article key={linha.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {linha.codigoLinha ? (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                          {linha.codigoLinha}
                        </span>
                      ) : null}
                      {linha.area ? (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                          {linha.area}
                        </span>
                      ) : null}
                      <StatusBadge
                        kind="custeio"
                        value={linha.custeio}
                        size="sm"
                      />
                      {!linha.ativa ? (
                        <StatusBadge
                          label="Inativa"
                          colorClass="bg-slate-200 text-slate-700 border-slate-300"
                          size="sm"
                        />
                      ) : null}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                      {linha.descricao}
                    </h3>
                  </div>

                  <div className="shrink-0 text-right space-y-1">
                    <div>
                      <div className="text-[11px] text-slate-500">Valor Total (PDT)</div>
                      <div className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatCurrencyBRL(metricas.valorTotalPdt)}
                      </div>
                    </div>
                    {metricas.valorTotalContratado !== null && (
                      <div>
                        <div className="text-[11px] text-slate-500">Valor Contratado</div>
                        <div className="text-sm font-bold text-slate-900 tabular-nums">
                          {formatCurrencyBRL(metricas.valorTotalContratado)}
                        </div>
                      </div>
                    )}
                    {(metricas.quantidade !== null || metricas.valorUnitario !== null) && (
                      <div className="text-[11px] text-slate-600 tabular-nums">
                        {formatQuantityBR(metricas.quantidade)} × {formatCurrencyBRL(metricas.valorUnitario)}
                      </div>
                    )}
                  </div>
                </div>

                <LinhaContratacao linha={linha} />
                <div className="grid grid-cols-2 gap-2.5 rounded-lg bg-slate-50 p-3 text-xs">
                  <div>
                    <div className="text-[11px] text-slate-500">
                      Status Contrato
                    </div>
                    <div className="mt-1">
                      {campos.statusContratoAtual ? (
                        <StatusBadge
                          kind="statusContrato"
                          value={campos.statusContratoAtual}
                          size="sm"
                        />
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] text-slate-500">
                      Tipo Contrato
                    </div>
                    <div className="mt-1">
                      {campos.tipoContratoAtual ? (
                        <StatusBadge
                          kind="tipoContrato"
                          value={campos.tipoContratoAtual}
                          size="sm"
                        />
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] text-slate-500">
                      Processo SEI Contratação
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] font-medium text-slate-800 break-all">
                      {campos.processoSeiContratacao || "—"}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] text-slate-500">Fornecedor</div>
                    <div className="mt-0.5 font-medium text-slate-800 break-words">
                      {campos.fornecedorNome || "—"}
                    </div>
                  </div>

                  <div className="col-span-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        Observação
                      </span>
                      {canEditObs ? (
                        <button
                          type="button"
                          onClick={() => onEditObservacao(linha)}
                          disabled={!unidadeAtiva}
                          title={
                            unidadeAtiva
                              ? linha.observacao
                                ? "Editar observação desta linha"
                                : "Adicionar observação nesta linha"
                              : "Reative a unidade para editar observações"
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <MessageSquarePlus className="h-3 w-3 text-blue-700" />
                          <span>
                            {linha.observacao ? "Editar obs." : "Adicionar obs."}
                          </span>
                        </button>
                      ) : null}
                    </div>
                    <div className="text-slate-700 whitespace-pre-wrap">
                      {linha.observacao || "—"}
                    </div>
                  </div>
                </div>

                {canFullEdit || canContractOnlyEdit ? (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {canFullEdit ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditLinhaFull(linha)}
                          className={
                            directorMode
                              ? "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                              : "inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          }
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onArchiveLinha(linha)}
                          className={
                            directorMode
                              ? "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                              : "inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                          }
                        >
                          <Archive className="h-3.5 w-3.5" />
                          <span>Arquivar</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onEditLinhaContract(linha)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                      >
                        <FileEdit className="h-3.5 w-3.5" />
                        <span>Atualizar Contratação</span>
                      </button>
                    )}
                  </div>
                ) : null}
              </article>
              );
            })}
          </div>
        )
      )}
    </section>
  );
}
