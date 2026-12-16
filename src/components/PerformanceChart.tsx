import { useState } from "react";
import { formatDateIndo, formatSwimTime } from "../lib/format";
import type { CompetitionRecord } from "../types";

interface PerformanceChartProps {
  records: CompetitionRecord[];
  title?: string;
}

function formatCommaSec(val: number): string {
  return val.toFixed(2).replace(".", ",");
}

function shortEventLabel(name: string, index: number): string {
  const clean = name.trim();
  if (clean.length <= 10) return clean;
  const firstWord = clean.split(/\s+/)[0];
  if (firstWord.length >= 3 && firstWord.length <= 10 && index === 0) {
    return firstWord.toUpperCase();
  }
  return `K${index + 1}`;
}

export function PerformanceChart({ records, title }: PerformanceChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (records.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Belum ada data catatan waktu untuk ditampilkan pada grafik.
      </div>
    );
  }

  const sorted = [...records].sort((a, b) =>
    a.competition_date.localeCompare(b.competition_date)
  );
  const times = sorted.map((r) => r.time_seconds);
  const pb = Math.min(...times);
  const limits = sorted
    .map((r) => r.limit_seconds)
    .filter((v): v is number => typeof v === "number" && v > 0);
  const activeLimit = limits.length > 0 ? limits[limits.length - 1] : null;

  const allValues = activeLimit !== null ? [...times, activeLimit] : times;
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);

  // Nice rounded Y-axis bounds (step 5 or 2 or 1 depending on spread)
  const spread = Math.max(2, rawMax - rawMin);
  const step = spread > 20 ? 10 : spread > 8 ? 5 : spread > 4 ? 2 : 1;
  const yMin = Math.max(0, Math.floor((rawMin - step * 0.5) / step) * step);
  const yMax = Math.ceil((rawMax + step * 0.8) / step) * step;

  const tickValues: number[] = [];
  for (let v = yMin; v <= yMax + 0.001; v += step) {
    tickValues.push(Number(v.toFixed(2)));
  }

  const width = 760;
  const height = 290;
  const left = 68;
  const right = 26;
  const top = 34;
  const bottom = 46;
  const chartW = width - left - right;
  const chartH = height - top - bottom;

  const xPad = sorted.length === 1 ? chartW / 2 : 36;
  const xPos = (idx: number) => {
    if (sorted.length === 1) return left + chartW / 2;
    const usableW = chartW - xPad * 2;
    return left + xPad + (idx / (sorted.length - 1)) * usableW;
  };

  // Standard Y axis: lower time at bottom, higher time at top (matches reference image)
  const yPos = (val: number) =>
    top + ((yMax - val) / Math.max(0.01, yMax - yMin)) * chartH;

  const points = sorted
    .map((r, i) => `${xPos(i).toFixed(1)},${yPos(r.time_seconds).toFixed(1)}`)
    .join(" ");

  const beatLimit = activeLimit !== null && pb <= activeLimit;
  const hoveredRecord = hoveredIdx !== null ? sorted[hoveredIdx] : null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            {title || "Grafik Performa Atlet"}
          </h3>
          <p className="text-xs text-slate-500">
            Tren catatan waktu (detik) — garis menurun menandakan peningkatan
            kecepatan atlet.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="rounded-xl bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 ring-1 ring-teal-700/20">
            Personal Best (PB): {formatSwimTime(pb)}
          </div>
          {activeLimit !== null && (
            <div
              className={`rounded-xl px-3 py-1.5 text-xs font-bold ring-1 ${
                beatLimit
                  ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                  : "bg-amber-50 text-amber-800 ring-amber-700/20"
              }`}
            >
              Target Limit: {activeLimit} detik{" "}
              {beatLimit ? "(Tembus ✓)" : "(Belum Tembus)"}
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-72 w-full min-w-[540px]"
          role="img"
          aria-label="Grafik performa catatan waktu atlet"
        >
          {/* Subtle Horizontal Grid Lines & Y Ticks */}
          {tickValues.map((tv) => {
            const y = yPos(tv);
            return (
              <g key={tv}>
                <line
                  x1={left}
                  y1={y}
                  x2={width - right}
                  y2={y}
                  stroke="#eceff3"
                  strokeWidth={1}
                />
                {/* Y Tick mark */}
                <line
                  x1={left - 5}
                  y1={y}
                  x2={left}
                  y2={y}
                  stroke="#1e293b"
                  strokeWidth={1.2}
                />
                <text
                  x={left - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-800 text-[11px]"
                >
                  {tv}
                </text>
              </g>
            );
          })}

          {/* Y-Axis Vertical Title */}
          <text
            x={18}
            y={top + chartH / 2}
            textAnchor="middle"
            transform={`rotate(-90 18 ${top + chartH / 2})`}
            className="fill-slate-800 text-[12px] font-medium"
          >
            Waktu (detik)
          </text>

          {/* Main Axes Spines (Left Y & Bottom X) */}
          <line
            x1={left}
            y1={top - 8}
            x2={left}
            y2={top + chartH}
            stroke="#1e293b"
            strokeWidth={1.4}
          />
          <line
            x1={left}
            y1={top + chartH}
            x2={width - right}
            y2={top + chartH}
            stroke="#1e293b"
            strokeWidth={1.4}
          />

          {/* Target Limit Dashed Line (Amber/Brown) */}
          {activeLimit !== null && (
            <line
              x1={left}
              y1={yPos(activeLimit)}
              x2={width - right}
              y2={yPos(activeLimit)}
              stroke="#9a6725"
              strokeWidth={1.8}
              strokeDasharray="6 4"
            />
          )}

          {/* Legend in Top Right (matching reference image) */}
          <g transform={`translate(${width - right - 210}, ${top - 16})`}>
            {/* Line 1: Catatan waktu */}
            <line
              x1={0}
              y1={6}
              x2={22}
              y2={6}
              stroke="#0f6b64"
              strokeWidth={2.5}
            />
            <circle cx={11} cy={6} r={3.5} fill="#0f6b64" />
            <text x={30} y={10} className="fill-slate-800 text-[11px]">
              Catatan waktu
            </text>

            {/* Line 2: Target limit */}
            {activeLimit !== null && (
              <g transform="translate(0, 18)">
                <line
                  x1={0}
                  y1={6}
                  x2={22}
                  y2={6}
                  stroke="#9a6725"
                  strokeWidth={1.8}
                  strokeDasharray="5 3"
                />
                <text x={30} y={10} className="fill-slate-800 text-[11px]">
                  Target limit: {activeLimit} detik
                </text>
              </g>
            )}
          </g>

          {/* Main Performance Line (Dark Teal) */}
          {sorted.length > 1 && (
            <polyline
              fill="none"
              stroke="#0f6b64"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points}
            />
          )}

          {/* Data Points, Value Labels & X-Axis Labels */}
          {sorted.map((r, i) => {
            const cx = xPos(i);
            const cy = yPos(r.time_seconds);
            const isHovered = hoveredIdx === i;
            return (
              <g
                key={r.id}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                {/* X Tick mark */}
                <line
                  x1={cx}
                  y1={top + chartH}
                  x2={cx}
                  y2={top + chartH + 5}
                  stroke="#1e293b"
                  strokeWidth={1.2}
                />
                {/* X Label */}
                <text
                  x={cx}
                  y={top + chartH + 20}
                  textAnchor="middle"
                  className="fill-slate-800 text-[11px] font-medium"
                >
                  {shortEventLabel(r.competition_name, i)}
                </text>

                {/* Data Point */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 6 : 4.5}
                  fill="#0f6b64"
                  stroke={isHovered ? "#ffffff" : "none"}
                  strokeWidth={isHovered ? 2 : 0}
                />

                {/* Value Label above point with comma decimal */}
                <text
                  x={cx}
                  y={cy - 10}
                  textAnchor="middle"
                  className="fill-slate-900 text-[11px] font-semibold"
                >
                  {formatCommaSec(r.time_seconds)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive Detail Bar on Hover / Legend Footer */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
        {hoveredRecord ? (
          <p className="font-medium text-slate-700">
            <strong className="text-teal-800">
              {hoveredRecord.competition_name}
            </strong>{" "}
            ({formatDateIndo(hoveredRecord.competition_date)}) •{" "}
            {hoveredRecord.distance_m}m {hoveredRecord.stroke} (
            {hoveredRecord.pool_length_m}m) • Waktu:{" "}
            <strong>{formatCommaSec(hoveredRecord.time_seconds)} detik</strong>
            {hoveredRecord.placement ? ` • ${hoveredRecord.placement}` : ""}
          </p>
        ) : (
          <p className="italic">
            Arahkan kursor ke titik grafik untuk melihat detail kejuaraan &
            tanggal lomba.
          </p>
        )}
        <span>Total {sorted.length} catatan lomba</span>
      </div>
    </div>
  );
}
