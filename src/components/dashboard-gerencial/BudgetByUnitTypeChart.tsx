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
      fill="var(--text-secondary)"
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
    <div
      className="surface-card rounded-xl p-3 shadow-lg text-xs min-w-[230px]"
      style={{ borderColor: "var(--border-strong)" }}
    >
      <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
        {formatUnitCategoryLabel(row.categoria)}
      </div>
      <div
        className="mt-0.5 text-[11px] tabular-nums"
        style={{ color: "var(--text-muted)" }}
      >
        {row.qtdUnidades} {row.qtdUnidades === 1 ? "unidade" : "unidades"} ·{" "}
        {row.qtdLinhas} {row.qtdLinhas === 1 ? "linha" : "linhas"} ·{" "}
        {formatPercentBR(row.pctTotal)} do recorte
      </div>

      <div
        className="mt-2.5 space-y-1.5 pt-2 tabular-nums"
        style={{ borderTop: "1px solid var(--border-hairline)" }}
      >
        <div className="flex items-center justify-between gap-4">
          <span
            className="flex items-center gap-1.5"
            style={{ color: "var(--text-secondary)" }}
          >
            <span className="h-2.5 w-3 rounded-xs hatch-fill inline-block" />
            Regular (Anual ×12)
          </span>
          <span
            className="font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            {formatCurrencyBRL(row.valorRegularAnual)}
          </span>
        </div>
        <div
          className="flex items-center justify-between gap-4 text-[11px] pl-4.5"
          style={{ color: "var(--text-muted)" }}
        >
          <span>Regular (Mensal)</span>
          <span>{formatCurrencyBRL(row.valorRegularMensal)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span
            className="flex items-center gap-1.5"
            style={{ color: "var(--text-secondary)" }}
          >
            <span
              className="h-2.5 w-3 rounded-xs inline-block"
              style={{ backgroundColor: "var(--bar-secondary)" }}
            />
            Investimento
          </span>
          <span
            className="font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            {formatCurrencyBRL(row.valorInvestimento)}
          </span>
        </div>
        <div
          className="flex items-center justify-between gap-4 pt-1.5 font-semibold"
          style={{
            borderTop: "1px solid var(--border-hairline)",
            color: "var(--text-primary)",
          }}
        >
          <span>Total Anualizado</span>
          <span style={{ color: "var(--brand-text)" }}>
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
    <section className="lg:col-span-7 surface-card rounded-xl p-5 flex flex-col justify-between gap-3">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">
            Orçamento Anualizado por Tipo de Unidade
          </h2>
          <p
            className="text-xs mt-0.5"
            style={{ color: "var(--text-muted)" }}
          >
            Regular (hachurado) vs. Investimento (sólido) · Clique na barra para filtrar
          </p>
        </div>

        <div
          className="flex items-center gap-3 text-[11px] font-medium shrink-0"
          style={{ color: "var(--text-muted)" }}
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2.5 rounded-xs hatch-fill inline-block" />
            Regular (×12)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3 h-2.5 rounded-xs inline-block"
              style={{ backgroundColor: "var(--bar-secondary)" }}
            />
            Investimento
          </span>
        </div>
      </div>

      {loading && chartData.length === 0 ? (
        <div
          className="h-[290px] flex items-center justify-center text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          Carregando distribuição por tipo de unidade...
        </div>
      ) : chartData.length === 0 ? (
        <div
          className="h-[290px] flex flex-col items-center justify-center gap-2 text-center"
          style={{ color: "var(--text-muted)" }}
        >
          <Building2 className="h-7 w-7 opacity-40" />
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
              <defs>
                <pattern
                  id="regularHatchPattern"
                  width="8"
                  height="8"
                  patternTransform="rotate(-45 0 0)"
                  patternUnits="userSpaceOnUse"
                >
                  <rect width="8" height="8" fill="var(--bar-hatch-base)" />
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="8"
                    stroke="var(--bar-hatch-stripe)"
                    strokeWidth="4"
                  />
                </pattern>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={false}
                stroke="var(--border-hairline)"
              />
              <XAxis
                type="number"
                domain={[0, maxTotal > 0 ? maxTotal * 1.05 : 100]}
                tickFormatter={(val: number) => formatCompactBRL(val)}
                tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                axisLine={{ stroke: "var(--border-hairline)" }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="shortLabel"
                width={102}
                tick={{ fontSize: 11, fill: "var(--text-secondary)", fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={<CustomUnitTypeTooltip />}
                cursor={{ fill: "var(--bg-hover)", opacity: 0.6 }}
              />
              <Bar
                dataKey="valorRegularAnual"
                name="Regular Anual (×12)"
                stackId="total"
                fill="url(#regularHatchPattern)"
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
                      fill="url(#regularHatchPattern)"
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
                fill="var(--bar-secondary)"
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
                      fill="var(--bar-secondary)"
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
        <div
          className="flex items-center justify-between rounded-lg px-3 py-1.5 text-[11px]"
          style={{
            backgroundColor: "var(--brand-soft)",
            border: "1px solid var(--brand-border)",
            color: "var(--brand-text)",
          }}
        >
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
