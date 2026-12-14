interface TickGaugeProps {
  /** Number of filled ticks (0 to 36). Ignored if `percent` is passed. */
  filled?: number;
  /** Fill percentage (0 to 100) mapped onto 36 ticks. */
  percent?: number;
  /** CSS color or variable for active ticks. */
  color?: string;
  className?: string;
}

const TOTAL_TICKS = 36;

export function TickGauge({
  filled,
  percent,
  color = "var(--brand)",
  className = "",
}: TickGaugeProps) {
  const activeCount =
    typeof percent === "number"
      ? Math.max(0, Math.min(TOTAL_TICKS, Math.round((percent / 100) * TOTAL_TICKS)))
      : Math.max(0, Math.min(TOTAL_TICKS, Math.round(filled ?? 0)));

  return (
    <div className={`tick-gauge ${className}`.trim()} aria-hidden="true">
      {Array.from({ length: TOTAL_TICKS }).map((_, idx) => (
        <div
          key={idx}
          className="tick"
          style={idx < activeCount ? { backgroundColor: color } : undefined}
        />
      ))}
    </div>
  );
}
