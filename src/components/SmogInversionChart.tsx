"use client";

import { useMemo } from "react";
import type { HourlySmogPoint } from "@/domain/types";

interface SmogInversionChartProps {
  readonly curve: readonly HourlySmogPoint[];
  readonly locationLabel: string;
}

export function SmogInversionChart({ curve, locationLabel }: SmogInversionChartProps) {
  const chartData = useMemo(() => {
    const width = 760;
    const height = 270;
    const padLeft = 52;
    const padRight = 20;
    const padTop = 24;
    const padBottom = 38;
    const plotWidth = width - padLeft - padRight;
    const plotHeight = height - padTop - padBottom;

    const maxPm = Math.max(60, ...curve.map((pt) => Math.max(pt.outdoorPm25, pt.indoorPm25)));
    const divisor = Math.max(1, curve.length - 1);

    const coords = curve.map((pt, index) => {
      const x = padLeft + (index / divisor) * plotWidth;
      const yOutdoor = padTop + plotHeight - (pt.outdoorPm25 / maxPm) * plotHeight;
      const yIndoor = padTop + plotHeight - (pt.indoorPm25 / maxPm) * plotHeight;
      return { ...pt, x, yOutdoor, yIndoor };
    });

    const outdoorPath = coords
      .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.yOutdoor.toFixed(1)}`)
      .join(" ");

    const indoorPath = coords
      .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.yIndoor.toFixed(1)}`)
      .join(" ");

    const peakOutdoor = curve.reduce(
      (best, cur) => (cur.outdoorPm25 > best.outdoorPm25 ? cur : best),
      curve[0] ?? {
        hour: 20,
        label: "20:00",
        outdoorPm25: 0,
        indoorPm25: 0,
        boundaryLayerMeters: 200,
        inversionActive: true
      }
    );

    const lowestOutdoor = curve.reduce(
      (best, cur) => (cur.outdoorPm25 < best.outdoorPm25 ? cur : best),
      peakOutdoor
    );

    return {
      width,
      height,
      padLeft,
      padTop,
      plotWidth,
      plotHeight,
      maxPm: Math.round(maxPm),
      coords,
      outdoorPath,
      indoorPath,
      peakOutdoor,
      lowestOutdoor
    };
  }, [curve]);

  return (
    <section
      aria-labelledby="inversion-chart-heading"
      className="rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-lg"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="inversion-chart-heading" className="text-xl font-bold text-slate-50">
            24-Hour Thermal Inversion &amp; Indoor Box-Model Decay
          </h2>
          <p className="mt-1 text-sm text-slate-200">
            Diurnal boundary-layer compression and indoor PM2.5 attenuation curve for{" "}
            <span className="font-semibold text-emerald-300">{locationLabel}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
          <span className="inline-flex items-center gap-2 text-rose-300">
            <span className="h-3 w-3 rounded-full bg-rose-400" aria-hidden="true" />
            Outdoor PM2.5 (μg/m³)
          </span>
          <span className="inline-flex items-center gap-2 text-emerald-300">
            <span className="h-3 w-3 rounded-full bg-emerald-400" aria-hidden="true" />
            Indoor Filtered PM2.5 (μg/m³)
          </span>
          <span className="inline-flex items-center gap-2 text-amber-300">
            <span className="h-3 w-3 rounded-sm bg-amber-400/30 border border-amber-300" aria-hidden="true" />
            Thermal Inversion Window
          </span>
        </div>
      </div>

      <div className="mt-5 overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartData.width} ${chartData.height}`}
          role="img"
          aria-label={`24-hour PM2.5 chart for ${locationLabel}. Peak outdoor smog reaches ${chartData.peakOutdoor.outdoorPm25} micrograms per cubic meter at ${chartData.peakOutdoor.label}, while cleanest dispersion window is ${chartData.lowestOutdoor.label} at ${chartData.lowestOutdoor.outdoorPm25} micrograms per cubic meter.`}
          className="h-auto w-full min-w-[600px]"
        >
          {/* Shaded morning (05:00-09:00) and evening (19:00-23:00) inversion bands */}
          {chartData.coords.slice(0, -1).map((pt, idx) => {
            if (!pt.inversionActive) {
              return null;
            }
            const next = chartData.coords[idx + 1]!;
            return (
              <rect
                key={`inv-${pt.hour}`}
                x={pt.x}
                y={chartData.padTop}
                width={Math.max(1, next.x - pt.x)}
                height={chartData.plotHeight}
                fill="rgba(251, 191, 36, 0.14)"
              />
            );
          })}

          {/* Horizontal gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = chartData.padTop + chartData.plotHeight * (1 - ratio);
            const labelVal = Math.round(chartData.maxPm * ratio);
            return (
              <g key={`grid-${ratio}`}>
                <line
                  x1={chartData.padLeft}
                  y1={y}
                  x2={chartData.padLeft + chartData.plotWidth}
                  y2={y}
                  stroke="#334155"
                  strokeDasharray="4 4"
                />
                <text
                  x={chartData.padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#e2e8f0"
                  fontSize="11"
                  fontWeight="600"
                >
                  {labelVal}
                </text>
              </g>
            );
          })}

          {/* X-axis hour ticks */}
          {chartData.coords
            .filter((pt) => pt.hour % 3 === 0)
            .map((pt) => (
              <text
                key={`tick-${pt.hour}`}
                x={pt.x}
                y={chartData.padTop + chartData.plotHeight + 22}
                textAnchor="middle"
                fill="#e2e8f0"
                fontSize="11"
                fontWeight="600"
              >
                {pt.label}
              </text>
            ))}

          {/* Outdoor & Indoor curves */}
          <path
            d={chartData.outdoorPath}
            fill="none"
            stroke="#fb7185"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d={chartData.indoorPath}
            fill="none"
            stroke="#34d399"
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          {/* Data nodes */}
          {chartData.coords
            .filter((pt) => pt.hour % 2 === 0)
            .map((pt) => (
              <g key={`node-${pt.hour}`}>
                <circle cx={pt.x} cy={pt.yOutdoor} r="3.5" fill="#fb7185" />
                <circle cx={pt.x} cy={pt.yIndoor} r="3.5" fill="#34d399" />
              </g>
            ))}
        </svg>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-amber-400/50 bg-slate-950 p-3.5">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
            Peak Inversion Trap
          </p>
          <p className="mt-1 text-sm text-slate-100">
            <span className="font-bold text-rose-300">
              {chartData.peakOutdoor.outdoorPm25} μg/m³
            </span>{" "}
            at <span className="font-semibold">{chartData.peakOutdoor.label}</span> (Boundary layer:{" "}
            {chartData.peakOutdoor.boundaryLayerMeters}m). Keep windows sealed &amp; avoid outdoor exertion.
          </p>
        </div>
        <div className="rounded-xl border border-emerald-400/50 bg-slate-950 p-3.5">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
            Optimal Dispersion &amp; Errand Window
          </p>
          <p className="mt-1 text-sm text-slate-100">
            <span className="font-bold text-emerald-300">
              {chartData.lowestOutdoor.outdoorPm25} μg/m³
            </span>{" "}
            around <span className="font-semibold">{chartData.lowestOutdoor.label}</span> (Boundary layer:{" "}
            {chartData.lowestOutdoor.boundaryLayerMeters}m). Best window for outdoor transit.
          </p>
        </div>
      </div>
      <details className="mt-4 rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs text-slate-200">
        <summary className="cursor-pointer font-bold text-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-400">
          Accessible 24-Hour Tabular Breakdown (Screen-Reader &amp; CSV View)
        </summary>
        <div className="mt-3 max-h-48 overflow-y-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-800 text-slate-300">
                <th scope="col" className="py-1.5 pr-3">Hour</th>
                <th scope="col" className="py-1.5 pr-3">Outdoor PM2.5</th>
                <th scope="col" className="py-1.5 pr-3">Indoor PM2.5</th>
                <th scope="col" className="py-1.5">Boundary Layer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900">
              {curve.map((pt) => (
                <tr key={`row-${pt.hour}`}>
                  <td className="py-1 pr-3 font-semibold">{pt.label}</td>
                  <td className="py-1 pr-3 text-rose-300">{pt.outdoorPm25} μg/m³</td>
                  <td className="py-1 pr-3 text-emerald-300">{pt.indoorPm25} μg/m³</td>
                  <td className="py-1">{pt.boundaryLayerMeters}m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
