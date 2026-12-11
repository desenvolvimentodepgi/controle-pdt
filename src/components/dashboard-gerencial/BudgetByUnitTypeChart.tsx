"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Building2 } from "lucide-react";
import { formatCurrencyBRL } from "@/lib/format";
import {
  formatCompactBRL,
  formatPercentBR,
  formatUnitCategoryLabel,
  shortenUnitCategory,
  type TipoUnidadeResumo,
} from "./types";

interface BudgetByUnitTypeChartProps {
  data: TipoUnidadeResumo[];
  selectedCategoria: string;
  loading?: boolean;
  onSelectCategoria: (categoria: string) => void;
}

interface ChartRow extends TipoUnidadeResumo {
  shortLabel: string;
  rightLabel: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ChartRow }>;
}

interface StackedEndLabelProps {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
  index?: number;
}

function renderStackedEndLabel(
  props: StackedEndLabelProps,
  rows: ChartRow[],
  segment: "regular" | "investimento"
) {
  const { x, y, width, height, index } = props;
  if (typeof index !== "number") return null;
  const row = rows[index];
  if (!row) return null;

  const hasInvestimento = row.valorInvestimento > 0;
  if (segment === "regular" && hasInvestimento) return null;
  if (segment === "investimento" && !hasInvestimento) return null;

  const numX = Number(x);
  const numY = Number(y);
  const numW = Number(width);
  const numH = Number(height);
  if (
    !Number.isFinite(numX) ||
    !Number.isFinite(numY) ||
    !Number.isFinite(numW) ||
    !Number.isFinite(numH)
  ) {
    return null;
  }

  return (
    <text
      x={numX + numW + 6}
      y={numY + numH / 2}
      fill="#334155"
      fontSize={11}
      fontWeight={600}
      dominantBaseline="central"
      textAnchor="start"
    >
      {row.rightLabel}
    </text>
  );
}

function CustomUnitTypeTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg text-xs backdrop-blur-xs min-w-[230px]">
      <div className="font-semibold text-slate-900">
        {formatUnitCategoryLabel(row.categoria)}
      </div>
      <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
        {row.qtdUnidades} {row.qtdUnidades === 1 ? "unidade" : "unidades"} ·{" "}
        {row.qtdLinhas} {row.qtdLinhas === 1 ? "linha" : "linhas"} ·{" "}
        {formatPercentBR(row.pctTotal)} do recorte
      </div>

      <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-full bg-blue-700" />
            Regular (Anual ×12)
          </span>
          <span className="font-semibold text-slate-900">
            {formatCurrencyBRL(row.valorRegularAnual)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500 pl-3.5">
          <span>Regular (Mensal)</span>
          <span>{formatCurrencyBRL(row.valorRegularMensal)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-full bg-amber-600" />
            Investimento
          </span>
          <span className="font-semibold text-slate-900">
            {formatCurrencyBRL(row.valorInvestimento)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1.5 font-semibold text-slate-900">
          <span>Total Anualizado</span>
          <span className="text-blue-700">
            {formatCurrencyBRL(row.valorTotalAnualizado)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function BudgetByUnitTypeChart({
  data,
  selectedCategoria,
  loading = false,
  onSelectCategoria,
}: BudgetByUnitTypeChartProps) {
  const chartData: ChartRow[] = data.map((row) => ({
    ...row,
    shortLabel: shortenUnitCategory(row.categoria),
    rightLabel: `${formatCompactBRL(row.valorTotalAnualizado)} (${row.qtdUnidades})`,
  }));

  const maxTotal = chartData.reduce(
    (acc, item) => Math.max(acc, item.valorTotalAnualizado),
    0
  );

  function handleBarClick(entry: unknown) {
    if (!entry || typeof entry !== "object") return;
    const record = entry as { categoria?: string; payload?: { categoria?: string } };
    const cat = record.categoria ?? record.payload?.categoria;
    if (cat) {
      onSelectCategoria(selectedCategoria === cat ? "" : cat);
    }
  }

  return (
    <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-3">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-slate-900">
            Orçamento por Tipo de Unidade
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Distribuição anualizada por tipologia · Clique em uma barra para filtrar
          </p>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-blue-700" />
            Regular (×12)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" />
            Investimento
          </span>
        </div>
      </div>

      {loading && chartData.length === 0 ? (
        <div className="h-[290px] flex items-center justify-center text-xs text-slate-400">
          Carregando distribuição por tipo de unidade...
        </div>
      ) : chartData.length === 0 ? (
        <div className="h-[290px] flex flex-col items-center justify-center gap-2 text-center text-slate-500">
          <Building2 className="h-7 w-7 text-slate-300" />
          <p className="text-xs font-medium">
            Nenhuma unidade encontrada com os filtros aplicados.
          </p>
        </div>
      ) : (
        <div className="h-[290px] w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 6, right: 98, left: 6, bottom: 4 }}
              barCategoryGap="22%"
            >
              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={false}
                stroke="#e2e8f0"
              />
              <XAxis
                type="number"
                domain={[0, maxTotal > 0 ? maxTotal * 1.05 : 100]}
                tickFormatter={(val: number) => formatCompactBRL(val)}
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={{ stroke: "#e2e8f0" }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="shortLabel"
                width={102}
                tick={{ fontSize: 11, fill: "#334155", fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={<CustomUnitTypeTooltip />}
                cursor={{ fill: "#f1f5f9", opacity: 0.7 }}
                wrapperStyle={{ zIndex: 50, pointerEvents: "none" }}
              />
              <Bar
                dataKey="valorRegularAnual"
                name="Regular Anual (×12)"
                stackId="total"
                fill="#1d4ed8"
                radius={[0, 0, 0, 0]}
                onClick={handleBarClick}
                className="cursor-pointer"
              >
                {chartData.map((entry) => {
                  const dimmed =
                    Boolean(selectedCategoria) &&
                    selectedCategoria !== entry.categoria;
                  return (
                    <Cell
                      key={`reg-${entry.categoria}`}
                      fill="#1d4ed8"
                      fillOpacity={dimmed ? 0.28 : 1}
                    />
                  );
                })}
                <LabelList
                  dataKey="rightLabel"
                  position="right"
                  content={(props) =>
                    renderStackedEndLabel(props, chartData, "regular")
                  }
                />
              </Bar>
              <Bar
                dataKey="valorInvestimento"
                name="Investimento"
                stackId="total"
                fill="#d97706"
                radius={[0, 4, 4, 0]}
                onClick={handleBarClick}
                className="cursor-pointer"
              >
                {chartData.map((entry) => {
                  const dimmed =
                    Boolean(selectedCategoria) &&
                    selectedCategoria !== entry.categoria;
                  return (
                    <Cell
                      key={`inv-${entry.categoria}`}
                      fill="#d97706"
                      fillOpacity={dimmed ? 0.28 : 1}
                    />
                  );
                })}
                <LabelList
                  dataKey="rightLabel"
                  position="right"
                  content={(props) =>
                    renderStackedEndLabel(props, chartData, "investimento")
                  }
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {selectedCategoria ? (
        <div className="flex items-center justify-between rounded-lg bg-blue-50/70 border border-blue-100 px-3 py-1.5 text-[11px] text-blue-800">
          <span>
            Filtrando por:{" "}
            <strong>{formatUnitCategoryLabel(selectedCategoria)}</strong>
          </span>
          <button
            type="button"
            onClick={() => onSelectCategoria("")}
            className="font-semibold hover:underline"
          >
            Mostrar todos
          </button>
        </div>
      ) : null}
    </section>
  );
}
