"use client";

import { memo } from "react";
import Link from "next/link";
import {
  formatCurrencyBRL,
  formatQuantityBR,
  roundCurrency,
} from "@/lib/format";
import { labels } from "@/lib/contratos/constants";
import { derivarMetricasLinha } from "@/lib/contratos/situacao";
import type { ReferenciaAtendimento } from "@/lib/contratos/consultas";
import { StatusBadge } from "@/components/StatusBadge";
import type { PlanoUnidadeItem } from "./types";

function isContratoAtendimento(atendimento: ReferenciaAtendimento): boolean {
  return Boolean(
    atendimento.contratoNumero ||
      atendimento.estagio === "ASSINADO" ||
      atendimento.estagio === "EM_EXECUCAO" ||
      atendimento.rota === "/contratos"
  );
}

function hrefAtendimento(atendimento: ReferenciaAtendimento): string {
  if (isContratoAtendimento(atendimento)) {
    return `/contratos/${atendimento.processoId}${atendimento.ancora ? `#${atendimento.ancora}` : ""}`;
  }
  return `/licitacoes/${atendimento.processoId}`;
}

function labelAtendimento(atendimento: ReferenciaAtendimento): string {
  if (isContratoAtendimento(atendimento)) {
    const numero =
      atendimento.contratoNumero?.trim() ||
      atendimento.nome.replace(/^Contrato\s+/i, "").trim();
    return `Contrato: ${numero}`;
  }
  const modalidadeLabel = labels[atendimento.tipo] ?? "Licitação";
  const textoProcesso = atendimento.sei?.trim() || atendimento.nome;
  return `${modalidadeLabel}: ${textoProcesso}`;
}

interface UnitItemsPanelProps {
  unidade: PlanoUnidadeItem;
  servicoFilterActive: boolean;
  onlyMatchingService: boolean;
  compact?: boolean;
}

const PERCENT_FMT = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function getCusteioShortLabel(custeio: string): string {
  if (custeio === "REGULAR") return "Regular";
  if (custeio === "INVESTIMENTO") return "Investimento";
  return custeio;
}

export const UnitItemsPanel = memo(function UnitItemsPanel({
  unidade,
  servicoFilterActive,
  onlyMatchingService,
  compact = false,
}: UnitItemsPanelProps) {
  const allLinhas = unidade.linhas ?? [];
  const visibleLinhas =
    servicoFilterActive && onlyMatchingService
      ? allLinhas.filter((l) => l.matchServico)
      : allLinhas;

  const hiddenCount = allLinhas.length - visibleLinhas.length;

  // Subtotal for filtered service within this unit (when service filter is active)
  const matchingLinhas = servicoFilterActive
    ? allLinhas.filter((l) => l.matchServico)
    : [];
  const matchingRegularMensal = roundCurrency(
    matchingLinhas
      .filter((l) => l.custeio !== "INVESTIMENTO")
      .reduce((sum, l) => sum + (Number(l.valorAtual) || 0), 0)
  );
  const matchingInvestimento = roundCurrency(
    matchingLinhas
      .filter((l) => l.custeio === "INVESTIMENTO")
      .reduce((sum, l) => sum + (Number(l.valorAtual) || 0), 0)
  );
  const matchingAnualizado = roundCurrency(
    matchingRegularMensal * 12 + matchingInvestimento
  );

  if (allLinhas.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 text-center text-xs text-slate-500">
        Esta unidade não possui itens ativos no Plano de Trabalho.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {servicoFilterActive && hiddenCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200/80 bg-blue-50/70 px-3 py-1.5 text-[11px] text-blue-900">
          <span>
            Exibindo <strong>{visibleLinhas.length}</strong> de{" "}
            <strong>{allLinhas.length}</strong> itens desta unidade (somente o
            serviço filtrado).
          </span>
          <span className="font-semibold tabular-nums">
            Subtotal do serviço na unidade:{" "}
            {formatCurrencyBRL(matchingAnualizado)}/ano
          </span>
        </div>
      ) : null}

      {compact ? (
        /* Mobile compact card list */
        <div className="space-y-2">
          {visibleLinhas.map((linha) => {
            const isMatch = servicoFilterActive && Boolean(linha.matchServico);
            const isRegular = linha.custeio !== "INVESTIMENTO";
            const metricas = derivarMetricasLinha(linha, linha.contratacao);
            return (
              <div
                key={linha.id}
                className={`rounded-lg border p-3 text-xs space-y-2 ${
                  isMatch
                    ? "border-blue-300 bg-blue-50/50"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {linha.codigoLinha ? (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                          {linha.codigoLinha}
                        </span>
                      ) : null}
                      {linha.area ? (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {linha.area}
                        </span>
                      ) : null}
                      <StatusBadge
                        kind="custeio"
                        value={linha.custeio}
                        label={getCusteioShortLabel(linha.custeio)}
                      />
                      {isMatch && !onlyMatchingService ? (
                        <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          Serviço filtrado
                        </span>
                      ) : null}
                    </div>
                    <p className="font-semibold text-slate-900 leading-snug">
                      {linha.descricao}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-md bg-slate-50/90 px-2.5 py-2">
                  <div>
                    <div className="text-[10px] uppercase tracking-wide text-slate-500">
                      Qtd. / Vl. Unit.
                    </div>
                    <div className="font-medium text-slate-800 tabular-nums">
                      {metricas.quantidade !== null || metricas.valorUnitario !== null
                        ? `${formatQuantityBR(metricas.quantidade)} × ${formatCurrencyBRL(metricas.valorUnitario)}`
                        : "—"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wide text-slate-500">
                      Valor Total (PDT)
                    </div>
                    <div className="font-bold text-slate-900 tabular-nums">
                      {formatCurrencyBRL(metricas.valorTotalPdt)}
                      <span className="ml-1 text-[10px] font-normal text-slate-500">
                        {isRegular ? "/mês" : "único"}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wide text-slate-500">
                      Valor Contratado
                    </div>
                    {metricas.valorTotalContratado !== null ? (
                      <div>
                        <div className="font-bold text-slate-900 tabular-nums">
                          {formatCurrencyBRL(metricas.valorTotalContratado)}
                        </div>
                        {metricas.diferenca !== null && (
                          <div
                            className={`text-[10px] font-semibold tabular-nums ${
                              metricas.diferenca > 0
                                ? "text-rose-600"
                                : metricas.diferenca < 0
                                  ? "text-emerald-600"
                                  : "text-slate-500"
                            }`}
                          >
                            {metricas.diferenca > 0 ? "+" : ""}
                            {formatCurrencyBRL(metricas.diferenca)}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-slate-400">—</div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="min-w-0 text-[11px] text-slate-600 space-y-0.5">
                    {linha.fornecedorNome ? (
                      <span className="block font-medium text-slate-700">
                        {linha.fornecedorNome}
                      </span>
                    ) : !linha.contratacao?.sucessor ? (
                      <span className="block font-medium text-slate-500">
                        Sem fornecedor
                      </span>
                    ) : null}
                    {linha.contratacao?.vigente ? (
                      <div className="text-[10px] text-slate-600">
                        <Link
                          href={hrefAtendimento(linha.contratacao.vigente)}
                          prefetch={false}
                          className="font-semibold text-blue-700 hover:underline"
                        >
                          {labelAtendimento(linha.contratacao.vigente)}
                        </Link>
                        {linha.contratacao.vigente.sei
                          ? ` · SEI ${linha.contratacao.vigente.sei}`
                          : ""}
                      </div>
                    ) : null}
                    {linha.contratacao?.sucessor ? (
                      <div className="text-[10px] text-slate-600">
                        <Link
                          href={hrefAtendimento(linha.contratacao.sucessor)}
                          prefetch={false}
                          className="font-semibold text-blue-700 hover:underline"
                        >
                          {labelAtendimento(linha.contratacao.sucessor)}
                        </Link>
                        {isContratoAtendimento(linha.contratacao.sucessor) &&
                        linha.contratacao.sucessor.sei
                          ? ` · SEI ${linha.contratacao.sucessor.sei}`
                          : ""}
                      </div>
                    ) : null}
                    {!linha.contratacao?.vigente &&
                    !linha.contratacao?.sucessor &&
                    linha.processoSeiContratacao ? (
                      <span className="block text-[10px] text-slate-500">
                        SEI: {linha.processoSeiContratacao}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <StatusBadge
                      kind="statusContrato"
                      value={linha.statusContratoAtual}
                      fallbackLabel="Não Contratado"
                    />
                    {linha.tipoContratoAtual &&
                    linha.tipoContratoAtual !== "NAO_CONTRATADO" &&
                    linha.tipoContratoAtual !== "N_A" ? (
                      <StatusBadge
                        kind="tipoContrato"
                        value={linha.tipoContratoAtual}
                      />
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Desktop compact nested table */
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-100/80 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th scope="col" className="px-3 py-2 whitespace-nowrap">
                  Código / Área
                </th>
                <th scope="col" className="px-3 py-2">
                  Serviço / Descrição
                </th>
                <th scope="col" className="px-3 py-2 whitespace-nowrap">
                  Custeio
                </th>
                <th
                  scope="col"
                  className="px-3 py-2 text-right whitespace-nowrap"
                >
                  Qtd. / Vl. Unit.
                </th>
                <th
                  scope="col"
                  className="px-3 py-2 text-right whitespace-nowrap"
                >
                  Valor Total (PDT)
                </th>
                <th
                  scope="col"
                  className="px-3 py-2 text-right whitespace-nowrap"
                >
                  Valor Total Contratado
                </th>
                <th scope="col" className="px-3 py-2">
                  Fornecedor / Status Contrato
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleLinhas.map((linha) => {
                const isMatch =
                  servicoFilterActive && Boolean(linha.matchServico);
                const isRegular = linha.custeio !== "INVESTIMENTO";
                const metricas = derivarMetricasLinha(linha, linha.contratacao);

                return (
                  <tr
                    key={linha.id}
                    className={
                      isMatch
                        ? "bg-blue-50/60 hover:bg-blue-50"
                        : "hover:bg-slate-50/80"
                    }
                  >
                    <td
                      className={`px-3 py-2.5 align-top whitespace-nowrap ${
                        isMatch ? "border-l-3 border-l-blue-600" : ""
                      }`}
                    >
                      <div className="font-mono text-[11px] font-semibold text-slate-800">
                        {linha.codigoLinha || "—"}
                      </div>
                      {linha.area ? (
                        <div className="mt-0.5 text-[10px] font-medium text-slate-500">
                          {linha.area}
                        </div>
                      ) : null}
                    </td>

                    <td className="px-3 py-2.5 align-top max-w-md">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-slate-900 leading-snug">
                          {linha.descricao}
                        </span>
                        {isMatch && !onlyMatchingService ? (
                          <span className="inline-flex items-center rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            Serviço filtrado
                          </span>
                        ) : null}
                      </div>
                      {linha.contratacao?.vigente ? (
                        <div className="mt-0.5 text-[11px] text-slate-600">
                          <Link
                            href={hrefAtendimento(linha.contratacao.vigente)}
                            prefetch={false}
                            className="font-semibold text-blue-700 hover:underline"
                          >
                            {labelAtendimento(linha.contratacao.vigente)}
                          </Link>
                          {linha.contratacao.vigente.sei
                            ? ` · SEI ${linha.contratacao.vigente.sei}`
                            : ""}
                        </div>
                      ) : null}
                      {linha.contratacao?.sucessor ? (
                        <div className="mt-0.5 text-[11px] text-slate-600">
                          <Link
                            href={hrefAtendimento(linha.contratacao.sucessor)}
                            prefetch={false}
                            className="font-semibold text-blue-700 hover:underline"
                          >
                            {labelAtendimento(linha.contratacao.sucessor)}
                          </Link>
                          {isContratoAtendimento(linha.contratacao.sucessor) &&
                          linha.contratacao.sucessor.sei
                            ? ` · SEI ${linha.contratacao.sucessor.sei}`
                            : ""}
                        </div>
                      ) : null}
                      {!linha.contratacao?.vigente &&
                      !linha.contratacao?.sucessor &&
                      linha.processoSeiContratacao ? (
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          SEI: {linha.processoSeiContratacao}
                        </div>
                      ) : null}
                    </td>

                    <td className="px-3 py-2.5 align-top whitespace-nowrap">
                      <StatusBadge
                        kind="custeio"
                        value={linha.custeio}
                        label={getCusteioShortLabel(linha.custeio)}
                      />
                    </td>

                    <td className="px-3 py-2.5 align-top text-right whitespace-nowrap tabular-nums">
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

                    <td className="px-3 py-2.5 align-top text-right whitespace-nowrap tabular-nums">
                      <div className="font-bold text-slate-900">
                        {formatCurrencyBRL(metricas.valorTotalPdt)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {isRegular
                          ? `Mensal · ${formatCurrencyBRL(roundCurrency(metricas.valorTotalPdt * 12))}/ano`
                          : "Valor único"}
                      </div>
                    </td>

                    <td className="px-3 py-2.5 align-top text-right whitespace-nowrap tabular-nums">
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

                    <td className="px-3 py-2.5 align-top">
                      <div className="flex flex-col items-start gap-1">
                        {linha.fornecedorNome ? (
                          <span className="font-medium text-slate-800 leading-snug">
                            {linha.fornecedorNome}
                          </span>
                        ) : !linha.contratacao?.sucessor ? (
                          <span className="font-normal text-slate-400">
                            Sem fornecedor
                          </span>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-1">
                          <StatusBadge
                            kind="statusContrato"
                            value={linha.statusContratoAtual}
                            fallbackLabel="Não Contratado"
                          />
                          {linha.tipoContratoAtual &&
                          linha.tipoContratoAtual !== "NAO_CONTRATADO" &&
                          linha.tipoContratoAtual !== "N_A" ? (
                            <StatusBadge
                              kind="tipoContrato"
                              value={linha.tipoContratoAtual}
                            />
                          ) : null}
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Subtotal Footer */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 rounded-lg border border-slate-200 bg-slate-100/70 px-3 py-2.5 text-xs">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Regular (Mensal)
          </div>
          <div className="mt-0.5 font-semibold text-slate-800 tabular-nums">
            {formatCurrencyBRL(unidade.valorRegular)}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Regular (Anual ×12)
          </div>
          <div className="mt-0.5 font-semibold text-slate-800 tabular-nums">
            {formatCurrencyBRL(unidade.valorRegularAnual)}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Investimento
          </div>
          <div className="mt-0.5 font-semibold text-slate-800 tabular-nums">
            {formatCurrencyBRL(unidade.valorInvestimento)}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">
            Total Anualizado
          </div>
          <div className="mt-0.5 font-bold text-slate-900 tabular-nums">
            {formatCurrencyBRL(unidade.valorTotalAnualizado)}
          </div>
        </div>
      </div>
    </div>
  );
});
